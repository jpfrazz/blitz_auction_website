import axios, {AxiosError} from 'axios';
import {
  AdminDiscordUser,
  AdminDraftSummary,
  AdminDraftTeamPlacement,
  AdminGuestAccount,
  AdminHallOfFameEligibleEntry,
  AdminHallOfFameTeamEntry,
  AdminRaceResult,
  AdminSeason2Draft,
  AdminTeamPlacementUpdate,
  HallOfFamePokemon,
  Pokemon,
} from "../../types";
import { BossBattleSubmissionBattle } from "./stats";

export interface LeaderboardEntry {
	user_id: string;
	username: string;
	global_name?: string | null;
	avatar?: string | null;
	win: number;
	loss: number;
	mmr: number;
	games_played: number;
	most_drafted_pokemon: Pokemon[];
}

export interface Season2LeaderboardEntry {
	user_id: string;
	username: string;
	global_name?: string | null;
	avatar?: string | null;
	win: number;
	loss: number;
	total_points: number;
	races_played: number;
	most_drafted_pokemon: Pokemon[];
}

const mockLeaderboardData: LeaderboardEntry[] = [
	{
		user_id: 'user-001',
		username: 'test',
		win: 52,
		loss: 18,
		mmr: 1695,
		games_played: 10,
		most_drafted_pokemon: [
			{ id: 700, name: 'Sylveon', form: '' },
			{ id: 296, name: 'Makuhita', form: '' },
			{ id: 309, name: 'Electrike', form: '' },
			{ id: 728, name: 'Popplio', form: '' },
			{ id: 653, name: 'Fennekin', form: '' },
		],
	},
	{
		user_id: 'user-002',
		username: 'Route119Rain',
		win: 38,
		loss: 18,
		mmr: 1582,
		games_played: 8,
		most_drafted_pokemon: [
			{ id: 170, name: 'Chinchou', form: '' },
			{ id: 704, name: 'Goomy', form: '' },
			{ id: 592, name: 'Frillish', form: '' },
			{ id: 679, name: 'Honedge', form: '' },
			{ id: 471, name: 'Glaceon', form: '' },
		],
	},
	{
		user_id: 'user-003',
		username: 'StoneBadgeEnjoyer',
		win: 20,
		loss: 22,
		mmr: 1509,
		games_played: 6,
		most_drafted_pokemon: [
			{ id: 513, name: 'Pansear', form: '' },
			{ id: 837, name: 'Rolycoly', form: '' },
			{ id: 296, name: 'Makuhita', form: '' },
			{ id: 443, name: 'Gible', form: '' },
			{ id: 570, name: 'Zorua', form: '' },
		],
	},
	{
		user_id: 'user-004',
		username: 'PikaPal',
		win: 25,
		loss: 10,
		mmr: 1590,
		games_played: 5,
		most_drafted_pokemon: [
			{ id: 196, name: 'Espeon', form: '' },
			{ id: 172, name: 'Pichu', form: '' },
			{ id: 1, name: 'Bulbasaur', form: '' },
		],
	},
	{
		user_id: 'user-005',
		username: 'GengarGrin',
		win: 16,
		loss: 5,
		mmr: 1550,
		games_played: 3,
		most_drafted_pokemon: [
			{ id: 92, name: 'Gastly', form: '' },
			{ id: 471, name: 'Glaceon', form: '' },
			{ id: 714, name: 'Noibat', form: '' },
		],
	},
	{
		user_id: 'user-006',
		username: 'SnorlaxSnacker',
		win: 7,
		loss: 7,
		mmr: 1490,
		games_played: 2,
		most_drafted_pokemon: [
			{ id: 216, name: 'Teddiursa', form: '' },
			{ id: 446, name: 'Munchlax', form: '' },
			{ id: 134, name: 'Vaporeon', form: '' },
		],
	},
	{
		user_id: 'user-007',
		username: 'EeveeExplorer',
		win: 6,
		loss: 8,
		mmr: 1475,
		games_played: 2,
		most_drafted_pokemon: [
			{ id: 196, name: 'Espeon', form: '' },
			{ id: 280, name: 'Ralts', form: '' },
		],
	},
	{
		user_id: 'user-008',
		username: 'DragonTamer',
		win: 6,
		loss: 1,
		mmr: 1560,
		games_played: 1,
		most_drafted_pokemon: [
			{ id: 696, name: 'Tyrunt', form: '' },
			{ id: 371, name: 'Bagon', form: '' },
		],
	},
	{
		user_id: 'user-009',
		username: 'AquaJetsetter',
		win: 3,
		loss: 4,
		mmr: 1480,
		games_played: 1,
		most_drafted_pokemon: [
			{ id: 7, name: 'Squirtle', form: '' },
			{ id: 320, name: 'Wailmer', form: '' },
		],
	},
	{
		user_id: 'user-010',
		username: 'RockSolid',
		win: 1,
		loss: 6,
		mmr: 1420,
		games_played: 1,
		most_drafted_pokemon: [
			{ id: 74, name: 'Geodude', form: '' },
			{ id: 95, name: 'Onix', form: '' },
		],
	},
	{
		user_id: 'user-011',
		username: 'Nathan’s Haters',
		win: 0,
		loss: 70,
		mmr: 60,
		games_played: 10,
		most_drafted_pokemon: [
			{ id: 664, name: 'Scatterbug', form: '' },
			{ id: 13, name: 'Weedle', form: '' },
		],
	},
	{
		user_id: 'user-012',
		username: 'LilTimmy',
		win: 2,
		loss: 12,
		mmr: 1100,
		games_played: 2,
		most_drafted_pokemon: [
			{ id: 821, name: 'Rookidee', form: '' },
			{ id: 263, name: 'Zigzagoon', form: '' },
		],
	},
	{
		user_id: 'user-013',
		username: 'OneandDone',
		win: 0,
		loss: 7,
		mmr: 1450,
		games_played: 1,
		most_drafted_pokemon: [
			{ id: 172, name: 'Pichu', form: '' },
			{ id: 173, name: 'Cleffa', form: '' },
		],
	},
];

const USE_MOCK_LEADERBOARD_API = false; // Set to false to use real API when available

export async function fetchLeaderboard(): Promise<LeaderboardEntry[]> {
	if (USE_MOCK_LEADERBOARD_API) {
		return Promise.resolve(mockLeaderboardData);
	}

	// Swap to backend endpoint when available.
	// Example expected route: GET /api/leaderboard
	const response = await axios.get('/api/leaderboard');

	if (response.status !== 200) {
		throw new Error(`Failed to fetch leaderboard: ${response.statusText}`);
	}

	return response.data;
}

export async function fetchSeason2Leaderboard(): Promise<Season2LeaderboardEntry[]> {
	const response = await axios.get('/api/leaderboard/season2');

	if (response.status !== 200) {
		throw new Error(`Failed to fetch season 2 leaderboard: ${response.statusText}`);
	}

	return response.data;
}

export async function fetchAdminCompletedDrafts(): Promise<AdminDraftSummary[]> {
  const response = await axios.get('/api/admin/drafts/completed');
  return response.data;
}

export interface AdminAutosaveLoadCount {
  team_id: number;
  player_name: string;
  autosave_load_click_count: number;
}

export async function fetchAdminAutosaveLoadCounts(draftId: string): Promise<AdminAutosaveLoadCount[]> {
  const response = await axios.get(`/api/admin/drafts/${encodeURIComponent(draftId)}/autosave-load-counts`);
  return response.data;
}

export async function fetchAdminSeason2Drafts(): Promise<AdminSeason2Draft[]> {
  const response = await axios.get('/api/admin/season2/drafts');
  return response.data;
}

export async function setAdminDraftSeason2(draft_id: string, season2: boolean): Promise<void> {
  await axios.post(`/api/admin/season2/drafts/${draft_id}`, { season2 });
}

export async function fetchAdminDraftTeamPlacements(draft_id: string): Promise<AdminDraftTeamPlacement[]> {
  const response = await axios.get(`/api/admin/drafts/${draft_id}/teams`);
  return response.data;
}

export async function fetchAdminHallOfFameTeams(): Promise<AdminHallOfFameTeamEntry[]> {
  const response = await axios.get('/api/admin/hall-of-fame-teams');
  return response.data;
}

export async function fetchAdminHallOfFameEligible(): Promise<AdminHallOfFameEligibleEntry[]> {
  const response = await axios.get('/api/admin/hall-of-fame-teams/eligible');
  return response.data;
}

export async function updateAdminHallOfFameTeam(
  teamId: number,
  hall_of_fame_team: HallOfFamePokemon[],
): Promise<void> {
  await axios.post(`/api/admin/hall-of-fame-teams/${teamId}`, { hall_of_fame_team });
}

export async function fetchAdminRaceResults(): Promise<AdminRaceResult[]> {
  const response = await axios.get('/api/admin/race-results');
  return response.data;
}

export async function removeAdminDraftTeam(draft_id: string, team_id: number): Promise<void> {
  await axios.delete(`/api/admin/drafts/${draft_id}/teams/${team_id}`);
}

export async function updateAdminDraftPlacements(
  draft_id: string,
  placements: AdminTeamPlacementUpdate[],
): Promise<void> {
  await axios.post(`/api/admin/drafts/${draft_id}/teams/update-placements`, { placements });
}

export async function fetchAdminDiscordUsers(): Promise<AdminDiscordUser[]> {
  const response = await axios.get('/api/admin/users');
  return response.data;
}

export async function updateAdminDiscordUser(
  user_id: string,
  payload: { mmr: number; wins: number; losses: number },
): Promise<void> {
  await axios.post(`/api/admin/users/${user_id}/update`, payload);
}

export async function fetchAdminGuests(): Promise<AdminGuestAccount[]> {
  const response = await axios.get('/api/admin/guests');
  return response.data;
}

export async function updateAdminGuestLink(
  guest_id: string,
  discord_user_id: string | null,
): Promise<void> {
  await axios.post(`/api/admin/guests/${guest_id}/link`, { discord_user_id });
}

export interface AdminBossBattleHistoryEntry {
  id: number;
  team_id: number;
  draft_id: string;
  user_id: string | null;
  guest_id: string | null;
  user_name: string | null;
  trainer_id: number;
  version: number | null;
  hours: number;
  minutes: number;
  seconds: number;
  is_loss: boolean;
  created_at: string;
}

export interface AdminBossBattleHistoryPage {
  rows: AdminBossBattleHistoryEntry[];
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
}

export async function fetchAdminBossBattleHistory(
  page: number,
): Promise<AdminBossBattleHistoryPage> {
  const response = await axios.get('/api/admin/boss-battle-history', {
    params: { page },
  });
  return response.data;
}

export interface AdminBossBattleSubmission {
  team_id: number;
  draft_id: string;
  draft_name: string | null;
  user_id: string | null;
  guest_id: string | null;
  user_name: string | null;
  battles: BossBattleSubmissionBattle[];
  note?: string | null;
  hall_of_fame_team?: HallOfFamePokemon[] | null;
  created_at: string;
}

export async function fetchAdminBossBattleSubmissions(): Promise<AdminBossBattleSubmission[]> {
  const response = await axios.get('/api/admin/boss-battle-submissions');
  return response.data;
}

export async function fetchPendingBossBattleSubmissionCount(): Promise<number> {
  const response = await axios.get('/api/admin/boss-battle-submissions/count');
  return response.data.count;
}

export async function approveBossBattleSubmission(
  teamId: number,
  battles?: BossBattleSubmissionBattle[],
  hallOfFameTeam?: HallOfFamePokemon[] | null,
): Promise<void> {
  await axios.post(`/api/admin/boss-battle-submissions/${teamId}/approve`, {
    battles,
    hall_of_fame_team: hallOfFameTeam ?? null,
  });
}

export async function rejectBossBattleSubmission(teamId: number): Promise<void> {
  await axios.post(`/api/admin/boss-battle-submissions/${teamId}/reject`);
}
