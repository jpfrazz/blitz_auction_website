use crate::{
    Draft, PgPool, achievements, handlers, match_requests, metrics::{self, MetricsCollector}, pokemon,
    stats, updates,
    users::{AuthBackend, Credentials},
};
use axum::{
    Router,
    extract::Request,
    http::{Method, StatusCode},
    middleware::{self, Next},
    response::Response,
    routing::{delete, get, post},
};
use axum_login::{AuthManagerLayer, AuthManagerLayerBuilder, AuthSession, AuthnBackend};
use dashmap::DashMap;
use oauth2::{AuthUrl, ClientId, ClientSecret, TokenUrl, basic::BasicClient};
use sqlx::postgres::PgPoolOptions;
use std::{env, sync::Arc, time::Duration};
use tower_http::cors::{Any, CorsLayer};
use tower_sessions::{Expiry, SessionManagerLayer};
use tower_sessions_sqlx_store_chrono::PostgresStore;
use uuid::Uuid;

type DraftCache = Arc<DashMap<Uuid, Arc<Draft>>>;
pub type SubmissionStore = DashMap<i64, crate::handlers::PendingBossBattleSubmission>;

#[derive(Clone, Debug)]
pub struct ServerState {
    pub db_pool: PgPool,
    pub drafts: DraftCache,
    pub metrics_collector: MetricsCollector,
    pub boss_battle_submissions: Arc<SubmissionStore>,
}

#[derive(Clone, Debug, strum::Display)]
pub enum ServerError {
    PgConnection(String),
    CannotServe(String),
    MissingEnv(String),
    PokemonData(String),
    MigrationError(String),
}

impl std::error::Error for ServerError {}

pub type Error = ServerError;

pub struct Server {
    server_state: ServerState,
}

impl Server {
    fn new(server_state: ServerState) -> Self {
        Self { server_state }
    }

    pub async fn build() -> Result<Self, Error> {
        let db_conn_string = env::var("DB_CONN_STRING").map_err(|e| {
            ServerError::MissingEnv(format!("missing DB_CONN_STRING: {}", e.to_string()))
        })?;
        let db_pool = PgPoolOptions::new()
            .max_connections(40)
            .min_connections(5)
            .acquire_timeout(Duration::from_secs(5))
            .idle_timeout(Duration::from_mins(10))
            .max_lifetime(Duration::from_hours(6)) // recommended to alleviate db memory leaks
            .connect(&db_conn_string)
            .await
            .map_err(|e| ServerError::PgConnection(e.to_string()))?;
        sqlx::migrate!("./migrations")
            .run(&db_pool)
            .await
            .map_err(|e| ServerError::MigrationError(e.to_string()))?;
        if let Err(e) = pokemon::init_pokemon_data(&db_pool).await {
            return Err(ServerError::PokemonData(format!(
                "failed to init pokemon data, {}",
                e.1
            )));
        };

        let metrics_collector = metrics::init_metrics_collector(db_pool.clone());
        let drafts = DraftCache::new(DashMap::new());
        let boss_battle_submissions = Arc::new(DashMap::new());
        let server_state = ServerState {
            db_pool,
            drafts,
            metrics_collector,
            boss_battle_submissions,
        };
        let server = Self::new(server_state);

        Ok(server)
    }

    async fn create_session_layer(&self) -> Result<SessionManagerLayer<PostgresStore>, Error> {
        let secure = match env::var("ENV").expect("ENV should be provided").as_str() {
            "PROD" => true,
            "DEV" => false,
            _ => true,
        };
        let session_store = PostgresStore::new(self.server_state.db_pool.clone());
        session_store
            .migrate()
            .await
            .map_err(|e| ServerError::PgConnection(e.to_string()))?;
        Ok(SessionManagerLayer::new(session_store)
            .with_secure(secure)
            .with_expiry(Expiry::OnInactivity(time::Duration::days(90)))
            .with_same_site(tower_sessions::cookie::SameSite::Lax))
    }

    async fn create_auth_layer(
        &self,
        session_layer: SessionManagerLayer<PostgresStore>,
    ) -> AuthManagerLayer<AuthBackend, PostgresStore> {
        let auth_url = AuthUrl::new("https://discord.com/oauth2/authorize".to_string())
            .expect("auth_url should be created");
        let token_url = TokenUrl::new("https://discord.com/api/oauth2/token".to_string())
            .expect("token_url should be created");
        let client_id = env::var("OAUTH_CLIENT_ID")
            .map(ClientId::new)
            .expect("CLIENT_ID should be provided.");
        let client_secret = env::var("OAUTH_CLIENT_SECRET")
            .map(ClientSecret::new)
            .expect("CLIENT_SECRET should be provided");
        let client = BasicClient::new(client_id)
            .set_client_secret(client_secret)
            .set_auth_uri(auth_url)
            .set_token_uri(token_url);
        let discord_token = env::var("DISCORD_TOKEN").expect("DISCORD_TOKEN should be provided");
        let discord_client = Arc::new(twilight_http::Client::new(discord_token));
        let discord_role_map = AuthBackend::get_role_map(discord_client.as_ref()).await;
        let auth_backend = AuthBackend::new(
            self.server_state.db_pool.clone(),
            client,
            discord_client,
            discord_role_map,
        );
        AuthManagerLayerBuilder::new(auth_backend, session_layer).build()
    }

    fn create_router(
        self,
        auth_layer: AuthManagerLayer<AuthBackend, PostgresStore>,
        cors_layer: CorsLayer,
    ) -> Router {
        let public_routes = Router::new()
            .route("/", get(|| async { "blitz auction api" }))
            .route("/pokemon", get(handlers::get_pokemon))
            .route("/pokemon/rental", get(handlers::get_rental_pokemon))
            .route("/drafts/{draft_id}", get(handlers::get_draft))
            .route(
                "/drafts/{draft_id}/pokemon",
                get(handlers::get_draft_pokemon),
            )
            .route(
                "/drafts/{draft_id}/current_auction",
                get(handlers::get_current_auction),
            )
            .route(
                "/drafts/{draft_id}/boss-battle-history",
                get(handlers::get_boss_battle_history),
            )
            .route("/login", get(handlers::discord_oauth_redirect))
            .route("/auth/discord/callback", get(handlers::discord_callback))
            .route("/me", get(handlers::me))
            .route("/leaderboard", get(stats::get_leaderboard))
            .route("/leaderboard/season2", get(stats::get_season2_leaderboard))
            .route("/stats", get(stats::get_stats_page_data))
            .route(
                "/stats/player/{user_id}",
                get(stats::get_player_profile_stats),
            )
            .route(
                "/stats/player-id/{username}",
                get(stats::get_player_id_by_name),
            )
            .route("/hall-of-fame-teams", get(handlers::get_hall_of_fame))
            .route("/updates", get(updates::get_blitz_updates))
            .route("/updates/achievements", post(updates::report_achievements))
            .route("/achievements/catalog", get(achievements::get_achievement_counts))
            .route("/achievements/catalog/{achievement_id}", get(achievements::get_achievement_players))
            .route("/updates/rankings", post(updates::report_rankings))
            .route("/avatar/{user_id}", get(handlers::get_user_avatar))
            .route(
                "/match-history/{user_id}",
                get(handlers::get_match_history_by_user_id),
            )
            .route(
                "/match-history/{user_id}/boss-history",
                get(handlers::get_boss_battle_history_batch),
            )
            .route(
                "/achievements/manual/{user_id}",
                get(achievements::get_manual_achievements),
            );

        let private_routes = Router::new()
            .route("/avatar/{user_id}", post(handlers::upload_profile_avatar))
            .route(
                "/drafts",
                get(handlers::list_open_drafts).post(handlers::create_draft),
            )
            .route("/drafts/{draft_id}", delete(handlers::delete_draft))
            .route("/ws/{draft_id}", get(handlers::websocket_handler))
            .route("/drafts/{draft_id}/join", post(handlers::join_draft))
            .route("/drafts/{draft_id}/ready", post(handlers::ready_up))
            .route("/drafts/{draft_id}/become-spectator", post(handlers::become_spectator))
            .route("/drafts/{draft_id}/bid", post(handlers::bid))
            .route(
                "/drafts/{draft_id}/auto-bid",
                get(handlers::get_auto_bid).post(handlers::set_auto_bid),
            )
                            .route("/drafts/{draft_id}/save", post(handlers::post_player_save))
                            .route("/drafts/{draft_id}/location", post(handlers::post_player_location))
                            .route("/drafts/{draft_id}/forfeit", post(handlers::post_player_forfeit))
                            .route("/drafts/{draft_id}/state-load-notification", post(handlers::post_state_load_notification))
            .route("/drafts/{draft_id}/autosave-load-click", post(handlers::post_autosave_load_click))
            .route("/drafts/{draft_id}/start", post(handlers::start_draft))
            .route("/drafts/{draft_id}/pause", post(handlers::pause_draft))
            .route("/drafts/{draft_id}/unpause", post(handlers::unpause_draft))
            .route(
                "/drafts/{draft_id}/one-v-one/pick",
                post(handlers::one_v_one_pick),
            )
            .route(
                "/drafts/{draft_id}/one-v-one/ban",
                post(handlers::one_v_one_ban),
            )
            .route(
                "/drafts/{draft_id}/one-v-one/toggle-timer",
                post(handlers::one_v_one_toggle_timer),
            )
            .route(
                "/drafts/{draft_id}/one-v-one/rps/pick",
                post(handlers::rps_pick),
            )
            .route(
                "/drafts/{draft_id}/one-v-one/rps/choose",
                post(handlers::rps_choose_first_pick),
            )
            .route(
                "/drafts/{draft_id}/booster/submit",
                post(handlers::booster_submit),
            )
            .route(
                "/drafts/{draft_id}/submit-results",
                post(handlers::submit_race_results),
            )
            .route(
                "/drafts/{draft_id}/race-results",
                get(handlers::get_draft_race_results)
                    .post(handlers::update_draft_race_results),
            )
            .route(
                "/admin/drafts/completed",
                get(handlers::get_admin_completed_drafts),
            )
            .route(
                "/admin/season2/drafts",
                get(handlers::get_admin_season2_drafts),
            )
            .route(
                "/admin/season2/drafts/{draft_id}",
                post(handlers::set_admin_draft_season2),
            )
            .route(
                "/admin/drafts/{draft_id}/teams",
                get(handlers::get_admin_draft_team_placements),
            )
            .route(
                "/admin/drafts/{draft_id}/autosave-load-counts",
                get(handlers::get_admin_autosave_load_counts),
            )
            .route(
                "/admin/drafts/{draft_id}/teams/update-placements",
                post(handlers::update_admin_draft_team_placements),
            )
            .route(
                "/admin/drafts/{draft_id}/teams/{team_id}",
                delete(handlers::remove_admin_draft_team),
            )
            .route(
                "/admin/recalculate-stats",
                post(handlers::admin_recalculate_all_stats),
            )
            .route(
                "/admin/achievements/{user_id}",
                post(achievements::set_manual_achievement),
            )
            .route("/admin/users", get(handlers::get_admin_discord_users))
            .route(
                "/admin/users/{user_id}/update",
                post(handlers::update_admin_discord_user),
            )
            .route("/admin/guests", get(handlers::get_admin_guests))
            .route(
                "/admin/guests/{guest_id}/link",
                post(handlers::update_admin_guest_link),
            )
            .route("/admin/boss-battle-history", get(handlers::get_admin_boss_battle_history))
            .route(
                "/admin/boss-battle-history/{id}/trainer",
                post(handlers::update_admin_boss_battle_trainer),
            )
            .route(
                "/boss-battle-submissions",
                get(handlers::get_my_boss_battle_submissions)
                    .post(handlers::post_boss_battle_submission),
            )
            .route(
                "/boss-battle-submissions/{team_id}/withdraw",
                post(handlers::withdraw_boss_battle_submission),
            )
            .route(
                "/admin/boss-battle-submissions",
                get(handlers::get_admin_boss_battle_submissions),
            )
            .route(
                "/admin/boss-battle-submissions/count",
                get(handlers::get_admin_boss_battle_submission_count),
            )
            .route(
                "/admin/boss-battle-submissions/{team_id}/approve",
                post(handlers::approve_boss_battle_submission),
            )
            .route(
                "/admin/boss-battle-submissions/{team_id}/reject",
                post(handlers::reject_boss_battle_submission),
            )
            .route("/admin/metrics", get(handlers::get_admin_metrics))
            .route(
                "/admin/hall-of-fame-teams",
                get(handlers::get_admin_hall_of_fame_teams),
            )
            .route(
                "/admin/hall-of-fame-teams/eligible",
                get(handlers::get_admin_hall_of_fame_eligible),
            )
            .route(
                "/admin/hall-of-fame-teams/{team_id}",
                post(handlers::update_admin_hall_of_fame_team),
            )
            .route(
                "/admin/race-results",
                get(handlers::get_admin_race_results),
            )
            .route(
                "/admin/race-results/auto-fill",
                post(handlers::admin_auto_fill_race_placements),
            )
            .route(
                "/drafts/{draft_id}/pending-settings",
                post(handlers::update_pending_draft_settings),
            )
            .route(
                "/drafts/{draft_id}/claim-eeveelution",
                post(handlers::claim_eeveelution),
            )
            .route(
                "/drafts/{draft_id}/unclaim-eeveelution",
                post(handlers::unclaim_eeveelution),
            )
            .route(
                "/drafts/{draft_id}/chats",
                get(handlers::get_draft_chats).post(handlers::create_draft_chat),
            )
            .route("/control-bindings", get(handlers::get_control_bindings).post(handlers::save_control_bindings))
            .route(
                "/match-requests",
                get(match_requests::list_match_requests).post(match_requests::create_match_request),
            )
            .route(
                "/match-requests/{request_id}",
                delete(match_requests::delete_match_request),
            )
            .route("/pokemon", post(handlers::post_pokemon_data))
            .route(
                "/pokemon_key_moves",
                post(handlers::post_pokemon_key_moves_data),
            )
            .route_layer(middleware::from_fn(auto_login_guest))
            .route("/logout", get(handlers::logout))
            .route("/guests/change-name", post(handlers::change_guest_name));

        let metrics_collector = self.server_state.metrics_collector.clone();

        let api_routes = Router::new()
            .merge(public_routes)
            .merge(private_routes)
            .route_layer(middleware::from_fn_with_state(
                metrics_collector,
                metrics::track_metrics_middleware,
            ))
            .with_state(self.server_state)
            .layer(auth_layer);

        Router::new()
            .merge(api_routes)
            .fallback(|| async { (StatusCode::NOT_FOUND, "") })
            .layer(cors_layer)
    }

    pub async fn serve(self) -> Result<(), Error> {
        let session_layer = self.create_session_layer().await?;
        let auth_layer = self.create_auth_layer(session_layer).await;
        let cors_layer = CorsLayer::new()
            .allow_methods([Method::GET, Method::POST])
            .allow_origin(Any);
        let router = self.create_router(auth_layer, cors_layer);
        let address = "[::]:3001".to_string();
        let listener = tokio::net::TcpListener::bind(address.clone())
            .await
            .map_err(|_e| ServerError::CannotServe(format!("unable to bind to {}", address)))?;
        println!("listening on {}", address);
        axum::serve(listener, router.into_make_service())
            .await
            .map_err(|e| ServerError::CannotServe(e.to_string()))?;
        Ok(())
    }
}

async fn auto_login_guest(
    mut auth: AuthSession<AuthBackend>,
    mut request: Request,
    next: Next,
) -> Result<Response, StatusCode> {
    if auth.user.is_some() {
        return Ok(next.run(request).await);
    }

    let guest_user = auth
        .backend
        .authenticate(Credentials::Guest)
        .await
        .map_err(|_e| StatusCode::INTERNAL_SERVER_ERROR)?
        .ok_or(StatusCode::INTERNAL_SERVER_ERROR)?;

    auth.login(&guest_user)
        .await
        .map_err(|_e| StatusCode::INTERNAL_SERVER_ERROR)?;

    request.extensions_mut().insert(auth);

    Ok(next.run(request).await)
}
