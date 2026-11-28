import { MatchHistoryTeam } from '../../types';
import { resolvePokemonIdentity } from '../../shared/utils/pokemonIdentity';

/**
 * Roster Market Value: the sum of the average sale price of the Pokemon a
 * player actually ends up with in a draft, priced with the profile's
 * `global_prices`.
 *
 * Auction rows are all wins, so every row counts. 1v1 and booster drafts also
 * persist BAN and LEFTOVER rows against the player who submitted them (booster
 * bans are stored with the banning player in `winning_user_id`). Those Pokemon
 * were never played with, so only PICK rows contribute in those formats.
 */
export function computeDraftRmv(
  team: Pick<MatchHistoryTeam, 'draft_type' | 'pokemon_drafted'>,
  prices: Map<string, number>,
): number {
  const pickOnly = team.draft_type === '1v1' || team.draft_type === 'booster';
  return (team.pokemon_drafted ?? []).reduce((sum, auction) => {
    if (pickOnly && auction.action !== 'PICK') return sum;
    const { key } = resolvePokemonIdentity(auction.name, auction.form || '');
    return sum + (prices.get(key) ?? 0);
  }, 0);
}
