import type { StatsPagePlayer, StatsPageTeamRow } from '../../types';
import {
  buildRacerDirectory,
  countGamesByPlayerId,
  countHallOfFamesByPlayerId,
  sortRacerDirectory,
} from './racerDirectory';

const player = (user_id: string, name: string, extra: Partial<StatsPagePlayer> = {}): StatsPagePlayer => ({
  user_id,
  user_name: name,
  global_name: null,
  is_guest: false,
  linked_user_id: null,
  rps_wins: 0,
  rps_losses: 0,
  achievements_earned: 0,
  ...extra,
});

const team = (team_id: number, draft_id: string, user_id: string | null, guest_id: string | null = null) =>
  ({ team_id, draft_id, user_id, guest_id }) as StatsPageTeamRow;

it('credits a linked guest race to its profile and counts each winning race once', () => {
  const players = [
    player('discord-1', 'Alpha'),
    player('guest-1', 'Alpha guest', { is_guest: true, linked_user_id: 'discord-1' }),
    player('discord-2', 'Beta'),
  ];
  const games = countGamesByPlayerId([
    team(1, 'd1', 'discord-1'),
    team(2, 'd2', 'guest-1'),
    team(3, 'd3', 'discord-2'),
  ], players);
  expect(games.get('discord-1')).toBe(2);
  expect(games.get('discord-2')).toBe(1);

  const hof = countHallOfFamesByPlayerId([
    { team_id: 1, user_id: 'discord-1', guest_id: null },
    { team_id: 1, user_id: 'discord-1', guest_id: null },
    { team_id: 2, user_id: null, guest_id: 'guest-1' },
  ], players);
  expect(hof.get('discord-1')).toBe(2);
  expect(hof.get('discord-2')).toBeUndefined();
});

it('builds the directory from registered players with games and sorts by each key', () => {
  const players = [
    player('a', 'Alpha', { achievements_earned: 5 }),
    player('b', 'Beta', { achievements_earned: 12 }),
    player('c', 'Gamma', { achievements_earned: 1 }),
    player('g', 'Guest', { is_guest: true, linked_user_id: 'a' }),
    player('d', 'Idle'),
  ];
  const games = new Map([['a', 30], ['b', 10], ['c', 20]]);
  const hof = new Map([['a', 1], ['b', 4], ['c', 2]]);
  const entries = buildRacerDirectory(players, games, hof);

  expect(entries.map((entry) => entry.player.user_id)).toEqual(['a', 'b', 'c']);
  expect(sortRacerDirectory(entries, 'races').map((entry) => entry.player.user_id)).toEqual(['a', 'c', 'b']);
  expect(sortRacerDirectory(entries, 'hof').map((entry) => entry.player.user_id)).toEqual(['b', 'c', 'a']);
  expect(sortRacerDirectory(entries, 'achievements').map((entry) => entry.player.user_id)).toEqual(['b', 'a', 'c']);
});

it('breaks ties by display name', () => {
  const entries = buildRacerDirectory([
    player('z', 'zed', { achievements_earned: 3 }),
    player('a', 'amy', { achievements_earned: 3 }),
  ], new Map([['z', 1], ['a', 1]]), new Map());
  expect(sortRacerDirectory(entries, 'achievements').map((entry) => entry.player.user_name))
    .toEqual(['amy', 'zed']);
});
