import { fetchPokemonList } from '../shared/api/pokemon';
import type { Pokemon } from '../types';
import { SPECIES_BY_ID, SpeciesInfo } from './speciesIdMap';
import { getIconName } from './speciesUtils';

/**
 * The run summary keys stats by the MiniIcons name of the drafted pick, but a
 * stored save holds the species the mon is *now* (usually an evolution of what
 * was drafted). This maps a save species id to the icons of every species in
 * its evolution line so an evolved mon's turn/KO totals still land on the row
 * for the Pokémon that was actually drafted.
 */
export interface RunStatLineage {
  /** MiniIcons names for the species itself and all of its pre-evolutions. */
  getIcons(romSpeciesId: number): string[];
}

const NINCADA_DEX_ID = 290;

// These families can change form mid-run with an item, ability, or move (Burmy
// Binder, Rotom Catalog, Aegislash Stance Change, Smeargle's Decorate). The save
// stores whichever form the mon currently has, so a saved form has to map back
// to every drafted form of that species too.
const FORM_CHANGING_BASE_IDS = new Set([235, 412, 413, 414, 479, 681]);

// Corsola's Galarian form and Cursola aren't a normal forward chain in the
// database rows, but the game treats them as one line. Share all three icons so
// a save in any stage credits the pick that started the line.
const LINKED_EVOLUTION_LINES = [
  [222, 986, 864], // Corsola -> Corsola-Galar -> Cursola
];

const LINKED_EVOLUTION_ICONS = new Map<number, string[]>();
for (const ids of LINKED_EVOLUTION_LINES) {
  const icons = ids
    .map((id) => SPECIES_BY_ID[id]?.icon)
    .filter((icon): icon is string => Boolean(icon));
  for (const id of ids) LINKED_EVOLUTION_ICONS.set(id, icons);
}

let lineagePromise: Promise<RunStatLineage> | null = null;

export function buildRunStatLineage(list: Pokemon[]): RunStatLineage {
  const byDexId = new Map<number, Pokemon[]>();
  const byName = new Map<string, Pokemon[]>();

  for (const pokemon of list) {
    const dexId = Number(pokemon.pokedex_id ?? pokemon.id);
    if (Number.isInteger(dexId) && dexId > 0) {
      const bucket = byDexId.get(dexId) ?? [];
      bucket.push(pokemon);
      byDexId.set(dexId, bucket);
    }
    const nameKey = (pokemon.name ?? '').trim().toLowerCase();
    if (nameKey) {
      const bucket = byName.get(nameKey) ?? [];
      bucket.push(pokemon);
      byName.set(nameKey, bucket);
    }
  }

  // Compare forms without punctuation/case so ROM "White Striped" matches a
  // database form spelled "White-Striped" (and vice versa).
  const formKey = (form: string | null | undefined): string =>
    (form ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '');

  const pickDbEntry = (candidates: Pokemon[], form: string): Pokemon | undefined => {
    if (candidates.length === 0) return undefined;
    const wanted = formKey(form);
    if (wanted) {
      const exact = candidates.find(
        (candidate) => formKey(candidate.form) === wanted
      );
      if (exact) return exact;
    }
    return candidates.find((candidate) => !formKey(candidate.form)) ?? candidates[0];
  };

  // ROM form names are usually suffixed ("Wooper-Paldea") while the database
  // keeps the form in its own column ("Wooper" + "Paldea"). Some database rows
  // include the suffix in the name too ("Aegislash-Shield" + "Shield"). Match
  // by the species' base dex id first so multi-word forms whose ROM name is
  // hyphenated but whose form column has spaces still resolve ("Basculin-
  // White-Striped" -> "Basculin" + "White Striped"). Without this, the climb
  // to the drafted base species stops and its KO/turn totals are lost.
  const resolveDbEntry = (info: SpeciesInfo): Pokemon | undefined => {
    const form = formKey(info.form);
    const fullNameEntry = pickDbEntry(
      byName.get(info.name.trim().toLowerCase()) ?? [],
      form
    );
    if (fullNameEntry) return fullNameEntry;

    const baseIdEntry = pickDbEntry(byDexId.get(info.baseId) ?? [], form);
    if (baseIdEntry) return baseIdEntry;

    let name = info.name;
    const rawForm = (info.form ?? '').trim().toLowerCase();
    if (rawForm) {
      // Try the form with both spaces and hyphens; ROM names use hyphens.
      const suffixes = [`-${rawForm}`, `-${rawForm.replace(/\s+/g, '-')}`, ` ${rawForm}`];
      const suffix = suffixes.find((candidate) => name.toLowerCase().endsWith(candidate));
      if (suffix) name = name.slice(0, -suffix.length);
    }

    return pickDbEntry(byName.get(name.trim().toLowerCase()) ?? [], form);
  };

  const iconForDbEntry = (pokemon: Pokemon): string => {
    const form = (pokemon.form ?? '').trim();
    const name = (pokemon.name ?? '').trim();
    if (!form) return getIconName(name);
    // Database rows that already carry the form in the name ("Basculegion-M"
    // + form "M") must not get it appended a second time.
    if (formKey(name).endsWith(formKey(form))) return getIconName(name);
    return getIconName(`${name}-${form.replace(/\s+/g, '-')}`);
  };

  const formFamilyIconsByBaseId = new Map<number, string[]>();
  for (const formInfo of Object.values(SPECIES_BY_ID)) {
    if (!FORM_CHANGING_BASE_IDS.has(formInfo.baseId)) continue;
    const icons = formFamilyIconsByBaseId.get(formInfo.baseId) ?? [];
    if (!icons.includes(formInfo.icon)) icons.push(formInfo.icon);
    formFamilyIconsByBaseId.set(formInfo.baseId, icons);
  }

  const cache = new Map<number, string[]>();

  const getIcons = (romSpeciesId: number): string[] => {
    const cached = cache.get(romSpeciesId);
    if (cached) return cached;

    const info = SPECIES_BY_ID[romSpeciesId];
    if (!info) {
      cache.set(romSpeciesId, []);
      return [];
    }

    const icons: string[] = [];
    const seenIcons = new Set<string>();
    const push = (icon: string) => {
      if (icon && !seenIcons.has(icon)) {
        seenIcons.add(icon);
        icons.push(icon);
      }
    };

    if (info?.icon) push(info.icon);

    let current = info ? resolveDbEntry(info) : undefined;
    const seenDexIds = new Set<number>();
    while (current) {
      const dexId = Number(current.pokedex_id ?? current.id);
      if (Number.isInteger(dexId) && dexId > 0) {
        if (seenDexIds.has(dexId)) break;
        seenDexIds.add(dexId);
      }

      push(iconForDbEntry(current));

      let parentId = current.evolves_from_id
        ? Number(current.evolves_from_id)
        : Number.NaN;
      // Shedinja is created alongside Ninjask from Nincada; a few datasets
      // leave its parent blank. Seed it so the split still resolves.
      if (!Number.isInteger(parentId) && iconForDbEntry(current) === 'shedinja') {
        parentId = NINCADA_DEX_ID;
      }
      if (!Number.isInteger(parentId) || parentId <= 0) break;

      const candidates = byDexId.get(parentId) ?? [];
      const parentForm = (current.evolves_from_form ?? '').trim().toLowerCase();
      current =
        (parentForm
          ? candidates.find(
              (candidate) => (candidate.form ?? '').trim().toLowerCase() === parentForm
            )
          : undefined) ??
        candidates.find((candidate) => !(candidate.form ?? '').trim()) ??
        candidates[0];
    }

    for (const icon of formFamilyIconsByBaseId.get(info.baseId) ?? []) {
      push(icon);
    }
    for (const icon of LINKED_EVOLUTION_ICONS.get(romSpeciesId) ?? []) {
      push(icon);
    }

    const result = icons.length > 0 ? icons : [getIconName(info.name, romSpeciesId)];
    cache.set(romSpeciesId, result);
    return result;
  };

  return { getIcons };
}

/** Fetches the species catalog once per page session. */
export function getRunStatLineage(): Promise<RunStatLineage> {
  if (!lineagePromise) {
    lineagePromise = fetchPokemonList()
      .then(buildRunStatLineage)
      .catch((error) => {
        lineagePromise = null;
        throw error;
      });
  }
  return lineagePromise;
}
