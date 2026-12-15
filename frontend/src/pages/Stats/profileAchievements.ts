import { fetchManualAchievements } from '../../shared/api/achievements';
import { fetchPokemonList } from '../../shared/api/pokemon';
import { fetchBossHistoryForUser, fetchHallOfFameEligible, fetchMatchHistoryByUserId, fetchPlayerProfileStats } from '../../shared/api/stats';
import { reportAchievementSnapshot } from '../../shared/api/updates';
import { fetchLeaderboard, fetchSeason2Leaderboard } from '../../shared/api/users';
import type { MatchHistoryTeam, PlayerProfileResponse, StatsAuction } from '../../types';
import { computePlayerAchievements, type AchievementContext, type PlayerAchievement } from './achievements';
import { casualBoosterDraftIds } from './boosterHistory';
import { computeWinningPicksByPokemonKey } from './costBreakdownKos';
import { computeDraftRmv } from './draftRmv';
import { casualOneVOneDraftIds } from './oneVOneHistory';
import { getSelectedPlayerIdentityIds } from './opponentLinks';

export async function fetchProfileAchievementSources() {
  const [hallOfFame, season1, season2, pokemon] = await Promise.all([
    fetchHallOfFameEligible(), fetchLeaderboard(), fetchSeason2Leaderboard(), fetchPokemonList(),
  ]);
  return { hallOfFame, leaderboardIds: new Set([...season1, ...season2].map((entry) => entry.user_id)), pokemon };
}

export function getJunkProfileDraftIds(auctions: StatsAuction[]) {
  const soldCounts = new Map<string, number>();
  for (const auction of auctions) {
    if (auction.winning_bid === null) continue;
    soldCounts.set(auction.draft_id, (soldCounts.get(auction.draft_id) ?? 0) + 1);
  }
  const junk = new Set<string>();
  soldCounts.forEach((count, id) => { if (count < 16 || count > 150) junk.add(id); });
  return junk;
}

export function computeProfileAchievements(
  profile: PlayerProfileResponse,
  player: AchievementContext['player'],
  matchHistory: MatchHistoryTeam[],
  bossBattleHistory: AchievementContext['bossBattleHistory'],
  sources: Awaited<ReturnType<typeof fetchProfileAchievementSources>>,
  manualOverrides: AchievementContext['manualOverrides'],
): PlayerAchievement[] {
  const { teams, auctions, players, winning_races } = profile.stats;
  const validDraftIds = new Set(profile.valid_draft_ids);
  const casual1v1DraftIds = casualOneVOneDraftIds(auctions);
  const casualBoosterIds = casualBoosterDraftIds(auctions, teams);
  const teamIds = new Set(matchHistory.map((team) => team.team_id));
  const winningRaces = (winning_races ?? []).filter((race) => teamIds.has(race.team_id));
  const winsByKey = computeWinningPicksByPokemonKey(winningRaces, auctions, teams, players, validDraftIds, casual1v1DraftIds, casualBoosterIds);
  const pool = profile.global_pokemon_keys ?? [];
  const prices = new Map(Object.entries(profile.global_prices));

  return computePlayerAchievements({
    ...sources,
    player,
    identityIds: getSelectedPlayerIdentityIds(player, players),
    matchHistory,
    bossBattleHistory,
    winningRaces,
    allWinningRaces: winning_races,
    pokemonPoolProgress: { won: pool.filter(({ key }) => winsByKey.has(key)).length, total: pool.length },
    allTeams: teams,
    auctions,
    allPlayers: players,
    validDraftIds,
    casual1v1DraftIds,
    casualBoosterDraftIds: casualBoosterIds,
    rmvByTeamId: new Map(matchHistory.map((team) => [team.team_id, computeDraftRmv(team, prices)])),
    manualOverrides,
    poolEntries: profile.pool_entries,
    priceHistory: profile.price_history,
    oneVOneOpponentSignatures: new Map(Object.entries(profile.one_v_one_opponent_signatures ?? {})),
  });
}

export async function refreshProfileAchievementSnapshot(userId: string, draftId: string, initializeOnly = false) {
  let profile = await fetchPlayerProfileStats(userId);
  const account = profile.stats.players.find((player) => player.user_id === userId);
  const profileId = account?.linked_user_id ?? userId;
  if (profileId !== userId) profile = await fetchPlayerProfileStats(profileId);
  const player = profile.stats.players.find((entry) => entry.user_id === profileId);
  if (!player) throw new Error('The player is missing from the profile data');

  const [history, bossHistory, sources, overrides] = await Promise.all([
    fetchMatchHistoryByUserId(profileId),
    fetchBossHistoryForUser(profileId),
    fetchProfileAchievementSources(),
    fetchManualAchievements(profileId),
  ]);
  const hasFinish = history.some((team) => team.draft_id === draftId && team.hall_of_fame_team?.length);
  if (initializeOnly && hasFinish) return profileId;
  if (!initializeOnly && !hasFinish) {
    throw new Error('The Hall of Fame finish is missing from the saved match history');
  }
  const junk = getJunkProfileDraftIds(profile.stats.auctions);
  const achievements = computeProfileAchievements(
    profile, player, history.filter((team) => !junk.has(team.draft_id)),
    new Map(Object.entries(bossHistory).map(([id, battles]) => [Number(id), battles])),
    sources, new Map(overrides.map((entry) => [entry.achievement_id, entry.earned])),
  );
  await reportAchievementSnapshot({
    user_id: profileId,
    initialize_only: initializeOnly,
    user_name: player.user_name,
    achievements: achievements.map(({ id, name, icon, earned }) => ({ id, name, icon, earned })),
  });
  return profileId;
}
