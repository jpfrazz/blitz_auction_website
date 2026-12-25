import type { StatsPagePlayer, StatsPageTeamRow } from '../../types';

export type RacerSortKey = 'races' | 'hof' | 'achievements';

export interface RacerSortOption {
  key: RacerSortKey;
  label: string;
}

/** Buttons of the Player Match History sort control, in display order. */
export const RACER_SORT_OPTIONS: RacerSortOption[] = [
  { key: 'races', label: 'Races Played' },
  { key: 'hof', label: 'Hall of Fames' },
  { key: 'achievements', label: 'Achievements' },
];

export const DEFAULT_RACER_SORT: RacerSortKey = 'races';

export interface RacerDirectoryEntry {
  player: StatsPagePlayer;
  /** Games shown on the card: the same count the directory always used. */
  gamesPlayed: number;
  hallOfFames: number;
  achievements: number;
}

/** A race that ended with a win over Steven or Wally (`winning_races`). */
export interface WinningRaceRow {
  team_id: number;
  user_id: string | null;
  guest_id: string | null;
}

/**
 * The id a team is credited to: its user id, or its guest id. Guests belong to
 * the profile of the Discord id they were linked to.
 */
function teamOwnerId(
  user_id: string | null | undefined,
  guest_id: string | null | undefined,
  guestOwner: Map<string, string>,
): string | null {
  if (user_id) return user_id;
  if (!guest_id) return null;
  return guestOwner.get(guest_id) ?? guest_id;
}

/**
 * Hall of Fame finishes per player id: one per race whose team belongs to the
 * player and ended with a champion win, guests credited to their linked
 * profile.
 */
export function countHallOfFamesByPlayerId(
  winningRaces: WinningRaceRow[] | undefined,
  players: StatsPagePlayer[],
): Map<string, number> {
  const guestOwner = new Map<string, string>();
  players.forEach((player) => {
    if (player.is_guest && player.linked_user_id) guestOwner.set(player.user_id, player.linked_user_id);
  });
  const counts = new Map<string, number>();
  const countedTeams = new Set<number>();
  (winningRaces ?? []).forEach((race) => {
    if (countedTeams.has(race.team_id)) return;
    countedTeams.add(race.team_id);
    const ownerId = teamOwnerId(race.user_id, race.guest_id, guestOwner);
    if (!ownerId) return;
    counts.set(ownerId, (counts.get(ownerId) ?? 0) + 1);
  });
  return counts;
}

/** Games played per player id from the team rows, guest ids credited to their profile. */
export function countGamesByPlayerId(
  teams: StatsPageTeamRow[] | undefined,
  players: StatsPagePlayer[],
): Map<string, number> {
  const guestOwner = new Map<string, string>();
  players.forEach((player) => {
    if (player.is_guest && player.linked_user_id) guestOwner.set(player.user_id, player.linked_user_id);
  });
  const counts = new Map<string, number>();
  (teams ?? []).forEach((team) => {
    const ownerId = teamOwnerId(team.user_id, team.guest_id, guestOwner);
    if (!ownerId) return;
    counts.set(ownerId, (counts.get(ownerId) ?? 0) + 1);
  });
  return counts;
}

/**
 * Builds the Player Match History directory: every registered player with at
 * least one game, carrying their races played, Hall of Fame finishes and
 * earned achievements so the list can be re-sorted without another request.
 */
export function buildRacerDirectory(
  players: StatsPagePlayer[] | undefined,
  gamesPlayedByPlayerId: Map<string, number>,
  hofByPlayerId: Map<string, number>,
): RacerDirectoryEntry[] {
  return (players ?? [])
    .filter((player) => !player.is_guest)
    .map((player) => ({
      player,
      gamesPlayed: gamesPlayedByPlayerId.get(player.user_id) ?? 0,
      hallOfFames: hofByPlayerId.get(player.user_id) ?? 0,
      achievements: player.achievements_earned ?? 0,
    }))
    .filter((entry) => entry.gamesPlayed > 0);
}

/** Players sorted by the chosen button, name as the tie-breaker. */
export function sortRacerDirectory(
  entries: RacerDirectoryEntry[],
  sortBy: RacerSortKey,
): RacerDirectoryEntry[] {
  const valueOf = (entry: RacerDirectoryEntry) => {
    if (sortBy === 'hof') return entry.hallOfFames;
    if (sortBy === 'achievements') return entry.achievements;
    return entry.gamesPlayed;
  };
  return [...entries].sort((a, b) => {
    const difference = valueOf(b) - valueOf(a);
    if (difference !== 0) return difference;
    const aName = a.player.global_name || a.player.user_name;
    const bName = b.player.global_name || b.player.user_name;
    return aName.localeCompare(bName) || a.player.user_id.localeCompare(b.player.user_id);
  });
}
