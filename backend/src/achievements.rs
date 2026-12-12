use axum::{Json, extract::{Path, Query, State}, http::StatusCode};
use axum_login::AuthSession;
use serde::{Deserialize, Serialize};

use crate::{AppError, server::ServerState, users::AuthBackend};

/// Keep in sync with `frontend/src/pages/Stats/achievements.ts`.
pub(crate) const VALID_ACHIEVEMENT_IDS: &[&str] = &[
    "early-bird",
    "grand-prix-racer",
    "250-club",
    "100-club",
    "25-club",
    "10-club",
    "true-love",
    "blitz-legend",
    "blitz-champion",
    "blitz-hero",
    "back-to-back",
    "impressive-host",
    "winner",
    "moneyballer",
    "worth-every-penny",
    "impatient",
    "sub-100-club",
    "sub-90-club",
    "sub-80-club",
    "sub-70-club",
    "sub-hour-club",
    "stingy",
    "say-less",
    "bidding-addict",
    "nobody-left-behind",
    "speed-freak",
    "easy-as-pie",
    "who-are-you",
    "the-chosen-one",
    "type-loyalist",
    "blessed-by-kagami",
    "pokemon-professor",
    "old-head",
    "clutch-master",
    "untiltable",
    "deathless",
    "hard-carried",
    "dark-horse-mvp",
    "schoolin-on-em",
    "how",
    "old-faithful",
    "artisan",
    "infinite-potential",
    "criminal",
    "good-as-new",
    "rainbow-warrior",
    "appliance-master",
    "doctors-worst-nightmare",
    "natural-born-gambler",
    "big-year",
    "fear-me",
    "takes-two-to-tango",
    "horsing-around",
    "sinister-hooded-gamer",
    "noble-sacrifice",
    "weird-flex-but-okay",
    "night-owl",
    "elite-mind",
    "seen-it-all",
    "stream-legend",
    "close-combatant",
    "rps-champion",
    "infinite-wisdom",
    "traitor",
    "around-the-world",
    "true-nuzlocker",
    "against-all-odds",
    "topsy-turvy",
    "vanilla-gamer",
    "we-saved-hoenn",
    "narrow-victory",
    "polar-opposites",
    "loyal-customer",
    "copycat",
    "hat-trick",
];

#[derive(Clone, Debug, Serialize, sqlx::FromRow)]
pub struct ManualAchievementOverride {
    pub achievement_id: String,
    pub earned: bool,
}

#[derive(Clone, Debug, Deserialize)]
pub struct ManualAchievementUpdate {
    pub achievement_id: String,
    pub earned: bool,
}

const CATALOG_PAGE_SIZE: i64 = 48;

// A registered profile is the canonical profile for its linked guests.
// Prefer the registered profile's snapshot once one exists, since it
// already includes the guest's race history.
const CATALOG_EARNERS: &str = r#"
    WITH candidates AS (
        SELECT COALESCE(guest.discord_user_id, snapshot.user_id) AS user_id,
               earned.achievement_id
        FROM achievement_earned_snapshots snapshot
        LEFT JOIN guests guest ON guest.user_id = snapshot.user_id
        CROSS JOIN LATERAL jsonb_array_elements_text(snapshot.earned_ids) AS earned(achievement_id)
        WHERE ($1::text IS NULL OR earned.achievement_id = $1)
          AND NOT EXISTS (
              SELECT 1 FROM achievement_earned_snapshots registered
              WHERE registered.user_id = guest.discord_user_id
          )
        UNION
        SELECT user_id, achievement_id
        FROM manual_achievements
        WHERE earned AND ($1::text IS NULL OR achievement_id = $1)
    ), earners AS (
        SELECT c.achievement_id, c.user_id, u.user_id IS NOT NULL AS is_registered,
               COALESCE(NULLIF(BTRIM(u.global_name), ''), u.user_name, g.user_name) AS display_name
        FROM candidates c
        LEFT JOIN users u ON u.user_id = c.user_id
        LEFT JOIN guests g ON g.user_id = c.user_id AND g.discord_user_id IS NULL
        LEFT JOIN manual_achievements override
            ON override.user_id = c.user_id AND override.achievement_id = c.achievement_id
        WHERE (u.user_id IS NOT NULL OR g.user_id IS NOT NULL)
          AND COALESCE(override.earned, TRUE)
    )
"#;

#[derive(Serialize, sqlx::FromRow)]
pub struct AchievementCount {
    achievement_id: String,
    player_count: i64,
}

pub async fn get_achievement_counts(
    State(state): State<ServerState>,
) -> Result<Json<Vec<AchievementCount>>, AppError> {
    let query = format!(
        "{CATALOG_EARNERS} SELECT achievement_id, COUNT(*) AS player_count FROM earners GROUP BY achievement_id"
    );
    let rows = sqlx::query_as::<_, AchievementCount>(&query)
        .bind(None::<&str>)
        .fetch_all(&state.db_pool)
        .await
        .map_err(|error| (StatusCode::INTERNAL_SERVER_ERROR, error.to_string()))?;
    Ok(Json(rows))
}

#[derive(Deserialize)]
pub struct AchievementPlayerPageQuery {
    #[serde(default)]
    page: u32,
}

#[derive(Serialize, sqlx::FromRow)]
struct AchievementPlayer {
    user_id: String,
    display_name: String,
}

#[derive(Serialize)]
pub struct AchievementPlayerPage {
    players: Vec<AchievementPlayer>,
    has_more: bool,
}

pub async fn get_achievement_players(
    State(state): State<ServerState>,
    Path(achievement_id): Path<String>,
    Query(params): Query<AchievementPlayerPageQuery>,
) -> Result<Json<AchievementPlayerPage>, AppError> {
    if !VALID_ACHIEVEMENT_IDS.contains(&achievement_id.as_str()) {
        return Err((StatusCode::NOT_FOUND, "unknown achievement id".to_string()));
    }

    let query = format!(
        "{CATALOG_EARNERS} SELECT user_id, display_name FROM earners WHERE is_registered
         ORDER BY LOWER(display_name), display_name, user_id LIMIT $2 OFFSET $3"
    );
    let mut players = sqlx::query_as::<_, AchievementPlayer>(&query)
        .bind(achievement_id)
        .bind(CATALOG_PAGE_SIZE + 1)
        .bind(i64::from(params.page) * CATALOG_PAGE_SIZE)
        .fetch_all(&state.db_pool)
        .await
        .map_err(|error| (StatusCode::INTERNAL_SERVER_ERROR, error.to_string()))?;
    let has_more = players.len() as i64 > CATALOG_PAGE_SIZE;
    players.truncate(CATALOG_PAGE_SIZE as usize);
    Ok(Json(AchievementPlayerPage { players, has_more }))
}

pub async fn get_manual_achievements(
    State(state): State<ServerState>,
    Path(user_id): Path<String>,
) -> Result<Json<Vec<ManualAchievementOverride>>, AppError> {
    let rows = sqlx::query_as::<_, ManualAchievementOverride>(
        "SELECT achievement_id, earned FROM manual_achievements WHERE user_id = $1",
    )
    .bind(&user_id)
    .fetch_all(&state.db_pool)
    .await
    .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    Ok(Json(rows))
}

pub async fn set_manual_achievement(
    State(state): State<ServerState>,
    Path(user_id): Path<String>,
    auth_session: AuthSession<AuthBackend>,
    Json(request): Json<ManualAchievementUpdate>,
) -> Result<(), AppError> {
    let user = auth_session
        .user
        .ok_or((StatusCode::UNAUTHORIZED, "user not authenticated".to_string()))?;
    if !user.is_site_admin() {
        return Err((
            StatusCode::FORBIDDEN,
            "only the site owner can edit achievements".to_string(),
        ));
    }

    if !VALID_ACHIEVEMENT_IDS.contains(&request.achievement_id.as_str()) {
        return Err((
            StatusCode::BAD_REQUEST,
            "unknown achievement id".to_string(),
        ));
    }

    let updated_by = user.get_user_id_string();
    sqlx::query(
        "INSERT INTO manual_achievements (user_id, achievement_id, earned, updated_by)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id, achievement_id) DO UPDATE
         SET earned = EXCLUDED.earned,
             updated_by = EXCLUDED.updated_by,
             updated_at = now()",
    )
    .bind(&user_id)
    .bind(&request.achievement_id)
    .bind(request.earned)
    .bind(&updated_by)
    .execute(&state.db_pool)
    .await
    .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    Ok(())
}
