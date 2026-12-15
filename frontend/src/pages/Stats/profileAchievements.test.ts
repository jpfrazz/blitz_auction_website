import { fetchManualAchievements } from '../../shared/api/achievements';
import { fetchPokemonList } from '../../shared/api/pokemon';
import { fetchBossHistoryForUser, fetchHallOfFameEligible, fetchMatchHistoryByUserId, fetchPlayerProfileStats } from '../../shared/api/stats';
import { reportAchievementSnapshot } from '../../shared/api/updates';
import { fetchLeaderboard, fetchSeason2Leaderboard } from '../../shared/api/users';
import type { MatchHistoryTeam, PlayerProfileResponse } from '../../types';
import { refreshProfileAchievementSnapshot } from './profileAchievements';

jest.mock('../../shared/api/achievements');
jest.mock('../../shared/api/pokemon');
jest.mock('../../shared/api/stats');
jest.mock('../../shared/api/updates');
jest.mock('../../shared/api/users');

const profile: PlayerProfileResponse = {
  stats: {
    players: [{ user_id: 'player', user_name: 'Player', is_guest: false, rps_wins: 0, rps_losses: 0 }],
    auctions: [], teams: [], legacy: [], winning_races: [], winning_run_kos: [],
  },
  global_prices: {}, valid_draft_ids: [], pool_entries: [], price_history: {}, global_pokemon_keys: [],
  one_v_one_opponent_signatures: {},
};
const run = { team_id: 1, draft_id: 'draft', draft_type: '1v1', created_at: '2026-12-15T10:00:00Z' } as MatchHistoryTeam;

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(fetchPlayerProfileStats).mockResolvedValue(profile);
  jest.mocked(fetchBossHistoryForUser).mockResolvedValue({});
  jest.mocked(fetchHallOfFameEligible).mockResolvedValue([]);
  jest.mocked(fetchLeaderboard).mockResolvedValue([]);
  jest.mocked(fetchSeason2Leaderboard).mockResolvedValue([]);
  jest.mocked(fetchPokemonList).mockResolvedValue([]);
  jest.mocked(fetchManualAchievements).mockResolvedValue([]);
});

it('reports a baseline before the finish and a new win after the Hall of Fame save', async () => {
  jest.mocked(fetchMatchHistoryByUserId).mockResolvedValueOnce([run]).mockResolvedValueOnce([
    { ...run, hall_of_fame_team: [{ name: 'Pikachu', icon: 'pikachu', ko_count: null }] },
  ]);

  await refreshProfileAchievementSnapshot('player', 'draft', true);
  await refreshProfileAchievementSnapshot('player', 'draft');

  expect(reportAchievementSnapshot).toHaveBeenNthCalledWith(1, expect.objectContaining({
    initialize_only: true,
    achievements: expect.arrayContaining([expect.objectContaining({ id: 'winner', earned: false })]),
  }));
  expect(reportAchievementSnapshot).toHaveBeenNthCalledWith(2, expect.objectContaining({
    initialize_only: false,
    achievements: expect.arrayContaining([expect.objectContaining({ id: 'winner', earned: true })]),
  }));
});

it('waits for the saved Hall of Fame finish before reporting', async () => {
  jest.mocked(fetchMatchHistoryByUserId).mockResolvedValue([run]);
  await expect(refreshProfileAchievementSnapshot('player', 'draft')).rejects.toThrow('missing');
  expect(reportAchievementSnapshot).not.toHaveBeenCalled();
});
