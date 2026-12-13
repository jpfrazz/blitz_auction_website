import type { RunMonStat, StatsAuction } from '../types';
import { EEVEELUTION_IDS } from './eevee';
import type { RunStatLineage } from './runStatLineage';
import type { RunStatSummary } from './runStatSummary';
import { SPECIES_BY_ID } from './speciesIdMap';
import { getIconName } from './speciesUtils';

/**
 * The egg can only hatch into one of these four babies. By the time a save is
 * posted the mon may have evolved, so every species in each family maps back to
 * the baby that was actually hatched. Keys are base/dex ids (the `baseId` on
 * SPECIES_BY_ID), which keeps mega forms such as Clefable-Mega in the family.
 */
const EGG_HATCH_FAMILIES = [
  { name: 'Cleffa', stages: [173, 35, 36] },
  { name: 'Igglybuff', stages: [174, 39, 40] },
  { name: 'Azurill', stages: [298, 183, 184] },
  { name: 'Togepi', stages: [175, 176, 468] },
];

export function isEggAuction(auction: StatsAuction): boolean {
  return auction.name.trim().toLowerCase().startsWith('egg');
}

export interface EggHatchStats {
  speciesId: number;
  name: string;
  summary: RunStatSummary;
}

/**
 * The egg's contents are not stored with the draft, so infer them from the
 * saved run: every drafted mon (and the gifted Eevee) is matched to its run
 * stat entry first, and the one remaining entry is the hatched Pokémon. Only
 * Igglybuff/Azurill/Togepi/Cleffa and their evolutions qualify, so unrelated
 * leftover mons can't be mistaken for the hatch.
 *
 * Returns null when there is no hatched mon or the match is ambiguous, so a
 * wrong species is never attributed to the egg.
 */
export function findEggHatchStats(
  stats: RunMonStat[] | null | undefined,
  auctions: StatsAuction[],
  lineage: RunStatLineage | null
): EggHatchStats | null {
  const draftedIcons = new Set<string>();
  for (const auction of auctions) {
    if (isEggAuction(auction)) continue;
    const fullName = auction.form ? `${auction.name}-${auction.form}` : auction.name;
    draftedIcons.add(getIconName(fullName));
  }

  const candidates = new Map<string, { mon: RunMonStat; name: string; stage: number }>();
  for (const mon of stats ?? []) {
    if (EEVEELUTION_IDS.has(mon.species_id)) continue;

    const species = SPECIES_BY_ID[mon.species_id];
    if (!species) continue;
    const family = EGG_HATCH_FAMILIES.find(({ stages }) => stages.includes(species.baseId));
    if (!family) continue;

    const mappedIcons = lineage?.getIcons(mon.species_id) ?? [];
    const icons = mappedIcons.length > 0
      ? mappedIcons
      : [getIconName(species.name, mon.species_id)];
    if (icons.some((icon) => draftedIcons.has(icon))) continue;

    // Older saves may retain a boxed pre-evolution alongside the same hatchling.
    const identity = `${mon.personality >>> 0}-${family.name}`;
    const stage = family.stages.indexOf(species.baseId);
    const previous = candidates.get(identity);
    if (!previous || stage > previous.stage) candidates.set(identity, { mon, name: family.name, stage });
  }

  if (candidates.size !== 1) return null;
  const [{ mon, name }] = Array.from(candidates.values());
  return {
    speciesId: mon.species_id,
    name,
    summary: {
      koCount: mon.ko_count,
      totalTurns: mon.total_turns,
      fainted: mon.fainted,
      faintedLevel: mon.fainted ? mon.level : null,
    },
  };
}
