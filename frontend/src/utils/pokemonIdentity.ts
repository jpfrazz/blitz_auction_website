import type { SaveBoxPokemon, SaveData, SavePokemon } from './parseSaveFile';
import { SPECIES_BY_ID } from './speciesIdMap';

type IdentifiableMon = Pick<SavePokemon, 'personality' | 'species_id'> | Pick<SaveBoxPokemon, 'personality' | 'species_id'>;

/**
 * Stable identity for a Pokémon in website state.
 *
 * A personality/PID is not unique in Blitz: Gen III's Nincada split creates
 * Ninjask and Shedinja by copying the source struct, so both legitimately have
 * the same PID. Keying maps, sets, React keys, or drag-and-drop IDs by PID alone
 * makes those two mons collide and lets one silently erase the other.
 *
 * Species distinguishes the pair (and any other legitimate PID collisions),
 * while `>>> 0` keeps the value stable if a PID ever arrives as a signed int.
 */
export const getMonIdentity = (mon: IdentifiableMon): string =>
  `${mon.personality >>> 0}-${mon.species_id}`;

const isMegaSpecies = (speciesId: number): boolean =>
  SPECIES_BY_ID[speciesId]?.form.startsWith('Mega') ?? false;

/** Mega evolution changes the ROM species ID without changing roster membership. */
export const getRosterMonIdentity = (mon: IdentifiableMon): string =>
  getMonIdentity(isMegaSpecies(mon.species_id)
    ? { personality: mon.personality, species_id: SPECIES_BY_ID[mon.species_id].baseId }
    : mon);

/** Prefer live party entries over stale box copies in older saved snapshots. */
export const getRosterEntries = (save: Pick<SaveData, 'party' | 'box'> | null) => {
  const entries = new Map<string, (SavePokemon | SaveBoxPokemon) & { _isParty: boolean }>();
  const add = (mon: SavePokemon | SaveBoxPokemon, _isParty: boolean) => {
    const key = getRosterMonIdentity(mon);
    const existing = entries.get(key);
    if (!existing || (existing._isParty === _isParty &&
      isMegaSpecies(mon.species_id) && !isMegaSpecies(existing.species_id))) {
      entries.set(key, { ...mon, _isParty });
    }
  };
  for (const mon of save?.party ?? []) add(mon, true);
  for (const mon of save?.box ?? []) add(mon, false);
  return Array.from(entries.values());
};
