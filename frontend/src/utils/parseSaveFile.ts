// Parses a raw GBA Emerald save file (Uint8Array) and returns structured data.
// Logic extracted from SaveChecker.tsx by FranklyNathan.
import { MAP_NAMES } from '../pages/Auction/mapNames';
import { SPECIES_BY_ID } from './speciesIdMap';

export const SECTION_SIZE = 4096;
export const NUM_SECTIONS = 14;
export const SLOT_SIZE = SECTION_SIZE * NUM_SECTIONS;
export const FOOTER_OFFSET = 0xff4;
export const SIGNATURE = 0x08012025;
const SECTOR_DATA_SIZE = 3968;
// Blitz allows one deposit, which goes in the first daycare slot.
// The compiled layout places SaveBlock1.daycare in its third chunk.
const DAYCARE_OFFSET = 0x2d3c - 2 * SECTOR_DATA_SIZE;

const ENCRYPTION_KEY_OFFSET = 0xac;
const MONEY_OFFSET = 0x4f0;
const VAR_BADGE_COUNT_OFFSET = 0x8d8;
const PLAYER_FAINT_COUNTER_OFFSET = 0x988;
const MAP_GROUP_OFFSET = 0x04;
const MAP_NUM_OFFSET = 0x05;
const PARTY_COUNT_OFFSET = 0x234;
const PARTY_START_OFFSET = 0x238;
const POKEMON_STRUCT_SIZE = 116;
const SUBSTRUCTURE_SIZE = 16;
const TRAINER_CARD_WINS_OFFSET = 0xEDD;
const TRAINER_CARD_WINS_COUNT_OFFSET = 0xF2B;
const TRAINER_CARD_WINS_MAX = 13;

const SUBSTRUCTURE_ORDERS = [
  'GAEM', 'GAME', 'GEAM', 'GEMA', 'GMAE', 'GMEA',
  'AGEM', 'AGME', 'AEGM', 'AEMG', 'AMGE', 'AMEG',
  'EGAM', 'EGMA', 'EAGM', 'EAMG', 'EMGA', 'EMAG',
  'MGAE', 'MGEA', 'MAGE', 'MAEG', 'MEGA', 'MEAG',
];

export const NATURES = [
  'Hardy', 'Lonely', 'Brave', 'Adamant', 'Naughty', 'Bold', 'Docile', 'Relaxed',
  'Impish', 'Lax', 'Timid', 'Hasty', 'Serious', 'Jolly', 'Naive', 'Modest',
  'Mild', 'Quiet', 'Bashful', 'Rash', 'Calm', 'Gentle', 'Sassy', 'Careful', 'Quirky',
];

// Mapping of trainer IDs to trainer names (for boss trainers)
const TRAINER_ID_TO_NAME: Record<number, string> = {
  // Gym Leaders (from opponents.h)
  265: "Roxanne", // TRAINER_ROXANNE_1
  855: "Viola", // TRAINER_VIOLA_1
  266: "Brawly", // TRAINER_BRAWLY_1
  267: "Wattson", // TRAINER_WATTSON_1
  268: "Flannery", // TRAINER_FLANNERY_1
  269: "Norman", // TRAINER_NORMAN_1
  270: "Winona", // TRAINER_WINONA_1
  271: "Tate & Liza", // TRAINER_TATE_AND_LIZA_1
  272: "Juan & Wallace", // TRAINER_JUAN_1
  601: "Maxie",
  34: "Archie",

  // Elite Four
  261: "Sidney", // TRAINER_SIDNEY
  262: "Phoebe", // TRAINER_PHOEBE
  263: "Glacia", // TRAINER_GLACIA
  264: "Drake", // TRAINER_DRAKE
  806: "Tucker", // TRAINER_TUCKER
  807: "Spenser", // TRAINER_SPENSER
  810: "Lucy", // TRAINER_LUCY
  811: "Brandon", // TRAINER_BRANDON
  804: "Steven", // TRAINER_STEVEN
  656: "Wally", // TRAINER_WALLY

  // Gym Leader Rematches (Versions 2 - 5)
  770: "Roxanne 2", // TRAINER_ROXANNE_2
  771: "Roxanne 3", // TRAINER_ROXANNE_3
  772: "Roxanne 4", // TRAINER_ROXANNE_4
  773: "Roxanne 5", // TRAINER_ROXANNE_5
  774: "Brawly 2", // TRAINER_BRAWLY_2
  775: "Brawly 3", // TRAINER_BRAWLY_3
  776: "Brawly 4", // TRAINER_BRAWLY_4
  777: "Brawly 5", // TRAINER_BRAWLY_5
  778: "Wattson 2", // TRAINER_WATTSON_2
  779: "Wattson 3", // TRAINER_WATTSON_3
  780: "Wattson 4", // TRAINER_WATTSON_4
  781: "Wattson 5", // TRAINER_WATTSON_5
  782: "Flannery 2", // TRAINER_FLANNERY_2
  783: "Flannery 3", // TRAINER_FLANNERY_3
  784: "Flannery 4", // TRAINER_FLANNERY_4
  785: "Flannery 5", // TRAINER_FLANNERY_5
  786: "Norman 2", // TRAINER_NORMAN_2
  787: "Norman 3", // TRAINER_NORMAN_3
  788: "Norman 4", // TRAINER_NORMAN_4
  789: "Norman 5", // TRAINER_NORMAN_5
  790: "Winona 2", // TRAINER_WINONA_2
  791: "Winona 3", // TRAINER_WINONA_3
  792: "Winona 4", // TRAINER_WINONA_4
  793: "Winona 5", // TRAINER_WINONA_5
  794: "Tate & Liza 2", // TRAINER_TATE_AND_LIZA_2
  795: "Tate & Liza 3", // TRAINER_TATE_AND_LIZA_3
  796: "Tate & Liza 4", // TRAINER_TATE_AND_LIZA_4
  797: "Tate & Liza 5", // TRAINER_TATE_AND_LIZA_5
  798: "Juan & Wallace 2", // TRAINER_JUAN_2
  799: "Juan & Wallace 3", // TRAINER_JUAN_3
  800: "Juan & Wallace 4", // TRAINER_JUAN_4
  801: "Juan & Wallace 5", // TRAINER_JUAN_5

  // Gym Leader Rematches (Versions 6 - 8)
  812: "Roxanne 6", // TRAINER_ROXANNE_6
  813: "Roxanne 7", // TRAINER_ROXANNE_7
  814: "Roxanne 8", // TRAINER_ROXANNE_8
  815: "Brawly 6", // TRAINER_BRAWLY_6
  816: "Brawly 7", // TRAINER_BRAWLY_7
  817: "Brawly 8", // TRAINER_BRAWLY_8
  818: "Wattson 6", // TRAINER_WATTSON_6
  819: "Wattson 7", // TRAINER_WATTSON_7
  820: "Wattson 8", // TRAINER_WATTSON_8
  821: "Flannery 6", // TRAINER_FLANNERY_6
  822: "Flannery 7", // TRAINER_FLANNERY_7
  823: "Flannery 8", // TRAINER_FLANNERY_8
  824: "Norman 6", // TRAINER_NORMAN_6
  825: "Norman 7", // TRAINER_NORMAN_7
  826: "Norman 8", // TRAINER_NORMAN_8
  827: "Winona 6", // TRAINER_WINONA_6
  828: "Winona 7", // TRAINER_WINONA_7
  829: "Winona 8", // TRAINER_WINONA_8
  830: "Tate & Liza 6", // TRAINER_TATE_AND_LIZA_6
  831: "Tate & Liza 7", // TRAINER_TATE_AND_LIZA_7
  832: "Tate & Liza 8", // TRAINER_TATE_AND_LIZA_8
  833: "Juan & Wallace 6", // TRAINER_JUAN_6
  834: "Juan & Wallace 7", // TRAINER_JUAN_7
  835: "Juan & Wallace 8", // TRAINER_JUAN_8
  856: "Viola 2",
  857: "Viola 3",
  858: "Viola 4",
  859: "Viola 5",
  860: "Viola 6",
  861: "Viola 7",
  862: "Viola 8",
};

export function getTrainerNameById(trainerId: number, version?: number): string {
  const baseName = TRAINER_ID_TO_NAME[trainerId] || `Trainer ${trainerId}`;

  // If version is provided and it's a gym leader, append version number
  if (version !== undefined) {
    // Gym leaders that have version numbers
    const gymLeaderIds = [265, 855, 266, 267, 268, 269, 270, 271, 272, 601, 34]; // Roxanne, Viola, Brawly, Wattson, Flannery, Norman, Winona, Tate & Liza, Juan & Wallace, Maxie, Archie
    if (gymLeaderIds.includes(trainerId)) {
      // Extract base name (remove " 1" if present)
      const baseWithoutVersion = baseName.replace(/ \d+$/, '');
      return `${baseWithoutVersion} ${version}`;
    }
  }

  return baseName;
}

export interface SaveIvs {
  hp: number;
  atk: number;
  def: number;
  spa: number;
  spd: number;
  spe: number;
}

export interface SavePokemon {
  personality: number;
  nickname: string;
  level: number;
  hp: number;
  max_hp: number;
  species_id: number;
  nature: string;
  ability_num: number;
  ivs: SaveIvs;
  moves: number[];
  /** Lifetime battle stats from the encrypted misc substructure. */
  total_turns?: number | null;
  ko_count?: number | null;
}

export interface SaveBoxPokemon {
  personality: number;
  nickname: string;
  species_id: number;
  ability_num: number;
  nature: string;
  ivs: SaveIvs;
  moves: number[];
  /** Lifetime battle stats from the encrypted misc substructure. */
  total_turns?: number | null;
  ko_count?: number | null;
}

/**
 * The game's misc substructure stores `u16 koCount; u16 totalTurns;` in the
 * low and high halves of the encrypted word at offset 12 (see pokemon.h).
 * The word at offset 8 holds ribbons/ability instead.
 */
export function decodeMonBattleCounts(battleCountsWord: number): { ko_count: number; total_turns: number } {
  const word = battleCountsWord >>> 0;
  return {
    ko_count: word & 0xffff,
    total_turns: (word >>> 16) & 0xffff,
  };
}

export interface TrainerCardWin {
  trainer_id: number;
  hours: number;
  minutes: number;
  seconds: number;
  is_loss: boolean;
  version?: number; // For gym leaders, indicates which version (1-8)
}

export interface SaveData {
  trainer_name: string;
  money: number;
  badge_count: number;
  map_name: string;
  party: SavePokemon[];
  box: SaveBoxPokemon[];
  daycare_occupied?: boolean;
  trainer_card_wins: TrainerCardWin[];
  most_recent_loss: TrainerCardWin | null;
  most_recent_loss_name: string | null;
  player_faint_counter: number | null;
  /** Legacy PIDs previously seen fainted, kept for old stored saves. */
  fainted_pids?: number[];
  /** Composite `personality-species` keys, persisted by the backend. */
  fainted_keys?: string[];
  /** Save file encryption key (from section 0), needed to decode the .sav's
   *  encrypted money and trainer-card data. */
  encryptionKey?: number;
}

// Money in this economy never legitimately exceeds this ceiling.
const MAX_VALID_MONEY = 80_000;
// Last plausible money seen, so a single corrupted parse falls back to the
// previous good value instead of flashing a junk amount.
let lastGoodMoney: number | null = null;

// ── Live RAM party parsing ──────────────────────────────────────────────────
// Blitz is a pokeemerald-expansion fork, so the in-RAM `struct Pokemon` is the
// SAME 116-byte layout as the `.sav` party section (96-byte BoxPokemon header +
// substructs, then status/level/mail/hp/maxHP + 5 stat words). Offsets mirror
// the save parser above: substructures @+32 with a 16-byte stride, checksum u16
// @+28 (computed by the game over the DECRYPTED 16 substruct words — see
// CalculateBoxMonChecksumReencrypt in src/pokemon.c), level @+100, current HP
// @+102, max HP @+104, IVs in the misc substructure @+4, ability bits 29-30 of
// the misc word @+8. Party entries are stored encrypted in EWRAM; every secure
// word is XORed with key = personality ^ otId before use. Empty slots are fully
// zeroed by the game.
const RAM_POKEMON_SIZE = 116;
const RAM_SUBSTRUCTURE_SIZE = 16;
const RAM_PARTY_SLOTS = 6;
const RAM_SUBSTRUCT_START = 32;
export const RAM_PARTY_BYTES = RAM_POKEMON_SIZE * RAM_PARTY_SLOTS;
const RAM_CHKSUM_WORDS = 16;

function readU32(bytes: Uint8Array, off: number): number {
  return (
    (bytes[off] |
      (bytes[off + 1] << 8) |
      (bytes[off + 2] << 16) |
      (bytes[off + 3] << 24)) >>>
    0
  );
}

function readU16(bytes: Uint8Array, off: number): number {
  return bytes[off] | (bytes[off + 1] << 8);
}

// Reads a Pokemon's 4 known moves from the encrypted "attacks" substructure.
// Works for both the 116-byte party `struct Pokemon` and the 96-byte box
// `struct BoxPokemon` (same substructure region @+32, 16-byte stride).
// Each move is an 11-bit field (move:11), so values are masked with 0x7FF.
function readMoves(bytes: Uint8Array, pStart: number, key: number, order: string): number[] {
  const attackIdx = order.indexOf('A');
  const attackOff = pStart + 32 + attackIdx * RAM_SUBSTRUCTURE_SIZE;
  const moves: number[] = [];
  for (let m = 0; m < 4; m++) {
    const raw = readU16(bytes, attackOff + m * 2);
    moves.push((raw ^ (m % 2 === 0 ? key & 0xffff : key >>> 16)) & 0x7ff);
  }
  return moves;
}

// Blitz checksum: sum of the 32 u16s covering the 64-byte substructure region
// (decrypted), compared against the stored u16 at +28. Matches the game's
// CalculateBoxMonChecksum which iterates ARRAY_COUNT(secure.raw) = 16 words.
function boxMonChecksumMatches(bytes: Uint8Array, slotOff: number, key: number): boolean {
  const expected = readU16(bytes, slotOff + 28);
  let sum = 0;
  for (let w = 0; w < RAM_CHKSUM_WORDS; w++) {
    const word = (readU32(bytes, slotOff + RAM_SUBSTRUCT_START + w * 4) ^ key) >>> 0;
    sum += (word & 0xffff) + (word >>> 16);
  }
  return (sum & 0xffff) === expected;
}

function ramSlotSpecies(bytes: Uint8Array, slotOff: number): number {
  const personality = readU32(bytes, slotOff);
  const key = (personality ^ readU32(bytes, slotOff + 4)) >>> 0;
  const growthIdx = SUBSTRUCTURE_ORDERS[personality % 24].indexOf('G');
  const growthOff = slotOff + RAM_SUBSTRUCT_START + growthIdx * RAM_SUBSTRUCTURE_SIZE;
  return (readU32(bytes, growthOff) ^ key) & 0x7ff;
}

// Maximum possible HP for any Pokémon at level 100 in the standard formula
// (Blissey: 255 base, 31 IV, 252 EV -> 714). Real data can never exceed it.
const MAX_STAT_LEVEL_100_HP = 714;

// Confirms a decoded slot is a real, formed Pokémon — not just bytes that
// happen to satisfy the raw shape fields. Reads of the WRONG region (the PC box
// in RAM or the save image, read with a party-slot stride) produce slots that
// pass the personality/level/HP shape checks but decode to species ids that do
// not exist in the ROM (e.g. the "Inari (Katana)", "Inari (Cobalion)" and
// "Inari (ID 1612)" garbage observed). SPECIES_BY_ID is auto-generated from the
// ROM's species list, so it is the ground truth for what a real Pokémon can be
// (including every later-gen species Blitz adds and the egg). The HP invariants
// are guaranteed by the HP formula; Shedinja is the one exception (max HP is
// forced to 1 regardless of level).
function isRamSlotDecodedPokemon(bytes: Uint8Array, slotOff: number): boolean {
  const species = ramSlotSpecies(bytes, slotOff);
  if (!(species in SPECIES_BY_ID)) return false;
  const level = bytes[slotOff + 100];
  const maxHp = readU16(bytes, slotOff + 104);
  if (maxHp < 1 || maxHp > MAX_STAT_LEVEL_100_HP) return false;
  // Shedinja's max HP is always 1, so it is the only species that may be below
  // its level.
  if (species !== 292 && maxHp < level) return false;
  return true;
}

// "Shape" check: personality non-zero, decrypts to a real Pokémon (see
// isRamSlotDecodedPokemon), level 1-100, positive max HP. Every real Pokémon
// passes these; random heap data fails them. This deliberately does NOT include
// the checksum, because Blitz (a race fork with a notebook/claim system that
// writes party mons directly) does not always maintain each mon's checksum in
// RAM — only the shape is reliable on a live party once its offset is known.
function isRamSlotShape(bytes: Uint8Array, slotOff: number): boolean {
  const personality = readU32(bytes, slotOff);
  if (personality === 0) return false;
  if (!isRamSlotDecodedPokemon(bytes, slotOff)) return false;
  const level = bytes[slotOff + 100];
  if (level < 1 || level > 100) return false;
  if (readU16(bytes, slotOff + 104) === 0) return false; // max_hp must be positive
  return true;
}

// A slot is "occupied" when its shape checks pass AND the checksum matches.
// The checksum is the primary gate for the scan (random heap data has a
// 1-in-65536 chance of passing it); shape alone is not enough to distinguish
// a 6-slot region from coincidence there.
function isRamSlotOccupied(bytes: Uint8Array, slotOff: number): boolean {
  if (!isRamSlotShape(bytes, slotOff)) return false;
  const personality = readU32(bytes, slotOff);
  const key = (personality ^ readU32(bytes, slotOff + 4)) >>> 0;
  return boxMonChecksumMatches(bytes, slotOff, key);
}

// An empty party slot is fully zeroed by the game (ZeroMonData), so checking
// the personality word alone is a safe, cheap emptiness test.
function isRamSlotZeroed(bytes: Uint8Array, slotOff: number): boolean {
  return readU32(bytes, slotOff) === 0;
}

/**
 * Returns the number of leading occupied slots if `partyOff` points at a live
 * party (6 × 116-byte slots) in emulator RAM, or null when it does not.
 *
 * Validation is purely slot-based: every leading slot must be a formed Pokemon
 * (personality non-zero, decrypts to a real species, level 1-100, positive max
 * HP) followed by zeroed empty slots. `requireChecksum` additionally demands
 * each slot's stored checksum match; the scan needs it to reject random heap
 * data, but the fast path (which already knows where the party lives) should
 * pass `false` since Blitz does not always keep party checksums current. There
 * is NO count-byte check — Blitz's globals just before `gPlayerParty` don't
 * match vanilla, and enemy-count-like bytes there made the old "both bytes
 * look like counts" rejection throw away the real party during battles.
 */
export function getRamPartyCount(
  bytes: Uint8Array,
  partyOff: number,
  requireChecksum = true
): number | null {
  if (partyOff < 4 || partyOff + RAM_PARTY_BYTES > bytes.length) return null;
  const valid = requireChecksum ? isRamSlotOccupied : isRamSlotShape;
  let count = 0;
  for (let i = 0; i < RAM_PARTY_SLOTS; i++) {
    const slotOff = partyOff + i * RAM_POKEMON_SIZE;
    if (valid(bytes, slotOff)) count++;
    else if (isRamSlotZeroed(bytes, slotOff)) break;
    else return null;
  }
  if (count === 0) return null;
  return count;
}

/**
 * Decodes a live party from emulator RAM starting at `partyOff`. Returns the
 * same SavePokemon[] shape as `parseSaveFile` so live data can replace the
 * `.sav`-parsed party field. `requireChecksum` is forwarded to
 * `getRamPartyCount` — the fast path passes false (see its docs).
 */
export function parseRamParty(
  bytes: Uint8Array,
  partyOff: number,
  requireChecksum = true
): SavePokemon[] {
  const count = getRamPartyCount(bytes, partyOff, requireChecksum) ?? 0;
  const party: SavePokemon[] = [];
  for (let i = 0; i < count; i++) {
    const slotOff = partyOff + i * RAM_POKEMON_SIZE;
    const personality = readU32(bytes, slotOff);
    const key = (personality ^ readU32(bytes, slotOff + 4)) >>> 0;
    const order = SUBSTRUCTURE_ORDERS[personality % 24];
    const growthIdx = order.indexOf('G');
    const miscIdx = order.indexOf('M');
    const growthOff = slotOff + RAM_SUBSTRUCT_START + growthIdx * RAM_SUBSTRUCTURE_SIZE;
    const miscOff = slotOff + RAM_SUBSTRUCT_START + miscIdx * RAM_SUBSTRUCTURE_SIZE;

    const species_id = (readU32(bytes, growthOff) ^ key) & 0x7ff;
    const packedIvs = (readU32(bytes, miscOff + 4) ^ key) >>> 0;
    const miscWord2 = (readU32(bytes, miscOff + 8) ^ key) >>> 0;
    const battleCountsWord = (readU32(bytes, miscOff + 12) ^ key) >>> 0;
    const { ko_count, total_turns } = decodeMonBattleCounts(battleCountsWord);

    const ivs: SaveIvs = {
      hp: packedIvs & 0x1f,
      atk: (packedIvs >> 5) & 0x1f,
      def: (packedIvs >> 10) & 0x1f,
      spe: (packedIvs >> 15) & 0x1f,
      spa: (packedIvs >> 20) & 0x1f,
      spd: (packedIvs >> 25) & 0x1f,
    };

    const hiddenNatureModifier = (bytes[slotOff + 18] >> 3) & 0x1f;

    party.push({
      personality,
      nickname: decodeString(bytes.slice(slotOff + 8, slotOff + 20)),
      level: bytes[slotOff + 100],
      hp: readU16(bytes, slotOff + 102),
      max_hp: readU16(bytes, slotOff + 104),
      species_id,
      ability_num: (miscWord2 >> 29) & 3,
      nature: NATURES[(personality % 25) ^ hiddenNatureModifier],
      ivs,
      moves: readMoves(bytes, slotOff, key, order),
      ko_count,
      total_turns,
    });
  }
  return party;
}

// Scores a candidate party offset for the scan. The count is the dominant
// signal: a real party has count 2-6 (every occupied slot passing the checksum
// + species/level/maxHP gates), while random heap data passing a 16-bit
// checksum is almost always a lone count-1 slot. A count byte that happens to
// agree (at partyOff-3 or -4) is only a tiebreaker — it never rejects, because
// during battles the bytes just before the party legitimately hold counts.
export function ramPartyScore(
  bytes: Uint8Array,
  partyOff: number
): { count: number; score: number } | null {
  const count = getRamPartyCount(bytes, partyOff);
  if (count === null) return null;
  if (count === 1) {
    // A lone slot is as likely to be a false positive as a real starter-only
    // party, so only trust it when a count byte agrees.
    if (bytes[partyOff - 3] !== 1 && bytes[partyOff - 4] !== 1) return null;
    return { count: 1, score: 6 };
  }
  const byteAgree = bytes[partyOff - 3] === count || bytes[partyOff - 4] === count;
  return { count, score: count * 4 + (byteAgree ? 2 : 0) };
}

/**
 * Scans the emulator's WASM heap for a valid live party and returns the
 * highest-scoring candidate (never just the first match, which can be a lone
 * checksum false positive). The party struct is 116-byte aligned, so candidates
 * are only checked on 4-byte boundaries. Empty heaps or ones that have not
 * started a game return null.
 */
export function findRamPartyOffset(bytes: Uint8Array, startOff = 0, endOff = bytes.length - RAM_PARTY_BYTES, exclude?: { start: number; end: number } | null): number | null {
  const end = Math.min(endOff, bytes.length - RAM_PARTY_BYTES);
  let best: { off: number; score: number } | null = null;
  for (let off = startOff; off <= end; off += 4) {
    if (exclude && off >= exclude.start && off < exclude.end) continue;
    const r = ramPartyScore(bytes, off);
    if (r && (!best || r.score > best.score || (r.score === best.score && off < best.off))) {
      best = { off, score: r.score };
    }
  }
  return best ? best.off : null;
}

/**
 * Locates every distinct copy of a party in RAM whose mon personalities match
 * the given set. The checksum-gated scan only finds the party when its
 * checksums happen to be current (right after a save load); Blitz then writes
 * party mons directly and the stored checksums go stale, so the live
 * `gPlayerParty` becomes invisible to that scan while static copies of it
 * (save-slot buffers) keep passing forever — which makes the site pin the wrong
 * region and "freeze". Personalities are stored PLAINTEXT at each slot's start,
 * so an identity match finds every copy (gPlayerParty included) regardless of
 * checksum state. Matching 6 specific u32s is collision-free in practice.
 *
 * Slot 0 is prefixed so random data costs only two u32 reads per offset.
 */
export function findRamPartyCopies(bytes: Uint8Array, personalities: number[], startOff = 0, endOff = bytes.length - RAM_PARTY_BYTES, exclude?: { start: number; end: number } | null): number[] {
  const ids = new Set<number>();
  for (const p of personalities) ids.add(p >>> 0);
  const start = Math.max(0, startOff);
  const end = Math.max(start, Math.min(endOff, bytes.length - RAM_PARTY_BYTES));
  const out: number[] = [];
  let last = -1;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let off = start; off <= end; off += 4) {
    if (exclude && off >= exclude.start && off < exclude.end) continue;
    if (!ids.has(view.getUint32(off, true))) continue;
    let count = 1;
    for (let s = 1; s < RAM_PARTY_SLOTS; s++) {
      const so = off + s * RAM_POKEMON_SIZE;
      const p = view.getUint32(so, true);
      if (p === 0) break; // empty tail slot
      if (!ids.has(p)) { count = -1; break; }
      count++;
    }
    if (count >= 2 && off - last >= RAM_PARTY_BYTES) {
      out.push(off);
      last = off;
    }
  }
  return out;
}

// Cheap stable hash of the raw party region; used to detect "has anything
// changed" without decoding + re-rendering on every poll.
export function hashRamParty(bytes: Uint8Array, partyOff: number): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < RAM_PARTY_BYTES; i++) {
    h ^= bytes[partyOff + i];
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16);
}

function decodeString(bytes: Uint8Array): string {
  let result = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === 0xff) break;
    if (b === 0x00) result += ' ';
    else if (b === 0x1b) result += 'é';
    else if (b === 0xad) result += '.';
    else if (b === 0xae) result += '-';
    else if (b >= 0xbb && b <= 0xd4) result += String.fromCharCode(b - 0xbb + 65);
    else if (b >= 0xd5 && b <= 0xee) result += String.fromCharCode(b - 0xd5 + 97);
    else if (b >= 0xa1 && b <= 0xaa) result += String.fromCharCode(b - 0xa1 + 48);
    // Any other byte is an unknown character. We ignore it to prevent '??' and allow parsing to continue.
  }
  return result.trim();
}

function decodeBcd(bcd: number): number {
  let result = 0;
  let multiplier = 1;
  while (bcd > 0) {
    const nibble = bcd & 0xf;
    result += nibble * multiplier;
    multiplier *= 10;
    bcd >>= 4;
  }
  return result;
}

// ---- Live warp-buffer read ----
// The Blitz decomp writes gLiveWarpStatus (a fixed 20-byte frame: magic
// 0xEA5A, mapGroup, mapNum, warpId, x, y, sequence, money) to the END of EWRAM
// (0x0203F000) on every map transition, so external tools can poll the
// player's current map AND money at a known GBA address without scanning the heap.
// The GBA EWRAM region sits at a session-stable offset inside the WASM heap;
// we discover that base once with findLiveMapEwramBase() and then every poll
// is a single readLiveMapFrame() call.
export const LIVE_WARP_EWRAM_BASE_OFFSET = 0x3f000;
const LIVE_WARP_MAGIC = 0xea5a;
const LIVE_WARP_BUFFER_SIZE = 20;
const LIVE_WARP_SEQUENCE_OFFSET = 0x0c;
// The Blitz decomp reuses the frame's pad byte as a live battle flag: the game
// mirrors gMain.inBattle into the buffer every main-loop frame, so a non-zero
// byte here means the player is mid-battle (wild, trainer, safari, frontier,
// link, or recorded — all covered automatically).
const LIVE_WARP_IN_BATTLE_OFFSET = 0x05;

export interface LiveMapFrame {
  mapGroup: number;
  mapNum: number;
  sequence: number;
  inBattle: boolean;
}

export function readLiveMapFrame(bytes: Uint8Array, ewramBase: number): LiveMapFrame | null {
  const off = ewramBase + LIVE_WARP_EWRAM_BASE_OFFSET;
  if (off < 0 || off + LIVE_WARP_BUFFER_SIZE > bytes.length) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint16(off, true) !== LIVE_WARP_MAGIC) return null;
  const sequence = view.getUint32(off + LIVE_WARP_SEQUENCE_OFFSET, true);
  if (sequence === 0) return null;
  return {
    mapGroup: view.getInt8(off + 2),
    mapNum: view.getInt8(off + 3),
    sequence,
    inBattle: view.getUint8(off + LIVE_WARP_IN_BATTLE_OFFSET) !== 0,
  };
}

// gEnemyParty's offset from the start of EWRAM (0x0202eae8 - 0x02000000, from
// the current Blitz build's pokeemerald.map). Must be re-checked if the ROM's EWRAM layout changes.
const ENEMY_PARTY_EWRAM_OFFSET = 0x2eae8;

export interface LiveMonStats { atk: number; def: number; spa: number; spd: number; spe: number }

// Party-slot stats sit after status(4)/level/mail/hp/maxHP in struct Pokemon
// (hp +102, maxHP +104, then attack, defense, speed, spAttack, spDefense).
export function readLiveEnemyParty(bytes: Uint8Array, ewramBase: number): Array<SavePokemon & { stats: LiveMonStats }> {
  const off = ewramBase + ENEMY_PARTY_EWRAM_OFFSET;
  if (getRamPartyCount(bytes, off, false) === null) return [];
  return parseRamParty(bytes, off, false).map((m, i) => {
    const s = off + i * RAM_POKEMON_SIZE;
    return {
      ...m,
      stats: {
        atk: readU16(bytes, s + 106),
        def: readU16(bytes, s + 108),
        spe: readU16(bytes, s + 110),
        spa: readU16(bytes, s + 112),
        spd: readU16(bytes, s + 114),
      },
    };
  });
}

export function findLiveMapEwramBase(
  bytes: Uint8Array,
  startOff: number,
  endOff: number,
  isValid: (mapGroup: number, mapNum: number) => boolean
): number | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let base = startOff; base <= endOff; base += 4) {
    const off = base + LIVE_WARP_EWRAM_BASE_OFFSET;
    if (off + LIVE_WARP_BUFFER_SIZE > bytes.length) break;
    // Fast byte check for the little-endian magic before touching the DataView,
    // which keeps a full heap pass cheap.
    if (bytes[off] !== (LIVE_WARP_MAGIC & 0xff)
        || bytes[off + 1] !== ((LIVE_WARP_MAGIC >> 8) & 0xff)) continue;
    if (view.getUint32(off + LIVE_WARP_SEQUENCE_OFFSET, true) === 0) continue;
    const mapGroup = view.getInt8(off + 2);
    const mapNum = view.getInt8(off + 3);
    if (mapGroup < 0 || mapNum < 0) continue;
    if (!isValid(mapGroup, mapNum)) continue;
    return base;
  }
  return null;
}

export function parseSaveFile(
  data: Uint8Array,
  pokemonMetadata: Record<string, any>,
  pokemonById: Map<number, any>
): SaveData {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);

  const getSlotSections = (slotOffset: number) => {
    const sectionOffsets: Record<number, number> = {};
    let validCount = 0;
    let maxSeq = 0;
    // Limit the scan to NUM_SECTIONS to prevent one slot candidate 
    // from "bleeding" into the other rotating save slot in the 128KB flash.
    // Standard Emerald uses 14 sections per slot.
    for (let i = 0; i < NUM_SECTIONS; i++) {
      const offset = slotOffset + i * SECTION_SIZE;
      if (offset + SECTION_SIZE > data.length) break;
      const sectionID = data[offset + FOOTER_OFFSET] | (data[offset + FOOTER_OFFSET + 1] << 8);
      const signature = view.getUint32(offset + FOOTER_OFFSET + 4, true);
      const seq = view.getUint32(offset + FOOTER_OFFSET + 8, true);
      if (signature === SIGNATURE && sectionID >= 0 && sectionID < NUM_SECTIONS) {
        sectionOffsets[sectionID] = offset;
        validCount += 1;
        if (seq !== 0xffffffff) maxSeq = Math.max(maxSeq, seq);
      }
    }
    return { slotOffset, sectionOffsets, validCount, maxSeq };
  };

  const possibleOffsets = [0, SLOT_SIZE];
  if (data.length >= SLOT_SIZE + 0x1000) {
    possibleOffsets.push(0x1000, 0x2000, 0x3000, 0x4000);
  }
  const slotCandidates = possibleOffsets
    .filter((o) => o + SECTION_SIZE <= data.length)
    .map(getSlotSections);

  const activeSlot = slotCandidates
    .filter((s) => s.validCount > 0)
    .sort((a, b) => b.validCount !== a.validCount ? b.validCount - a.validCount : b.maxSeq - a.maxSeq)[0];

  if (!activeSlot || activeSlot.validCount < 10) {
    throw new Error('Unable to locate a valid save slot.');
  }

  const { sectionOffsets } = activeSlot;
  const s0 = sectionOffsets[0];
  const s1 = sectionOffsets[1];
  if (s0 === undefined || s1 === undefined) {
    throw new Error('Required save sections not found.');
  }

  const s3 = sectionOffsets[3];
  let daycare_occupied = false;
  if (s3 !== undefined) {
    const start = s3 + DAYCARE_OFFSET;
    const personality = view.getUint32(start, true);
    const key = personality ^ view.getUint32(start + 4, true);
    const growthIndex = SUBSTRUCTURE_ORDERS[personality % 24].indexOf('G');
    const growthOffset = start + 32 + growthIndex * SUBSTRUCTURE_SIZE;
    daycare_occupied = ((view.getUint32(growthOffset, true) ^ key) & 0x7ff) !== 0;
  }

  const encryptionKey = view.getUint32(s0 + ENCRYPTION_KEY_OFFSET, true);
  const trainer_name = decodeString(data.slice(s0, s0 + 12));
  const rawMoney = view.getUint32(s1 + MONEY_OFFSET, true);
  const parsedMoney = (rawMoney ^ encryptionKey) >>> 0;
  // Reject implausible money (torn read / corrupted encryption-key XOR) by
  // falling back to the last good value. Keeps the display stable when the
  // emulator reads the flash file mid-write.
  const money =
    parsedMoney > MAX_VALID_MONEY && lastGoodMoney !== null ? lastGoodMoney : parsedMoney;
  if (money <= MAX_VALID_MONEY) lastGoodMoney = money;

  const mapGroup = data[s1 + MAP_GROUP_OFFSET];
  const mapNum = data[s1 + MAP_NUM_OFFSET];
  const map_name =
    MAP_NAMES[mapGroup]?.[mapNum] || `Unknown Map (${mapGroup}, ${mapNum})`;

  const partyCount = Math.min(data[s1 + PARTY_COUNT_OFFSET], 6);
  const party: SavePokemon[] = [];

  for (let i = 0; i < partyCount; i++) {
    const pStart = s1 + PARTY_START_OFFSET + i * POKEMON_STRUCT_SIZE;
    const personality = view.getUint32(pStart, true);
    const otId = view.getUint32(pStart + 4, true);
    const key = (personality ^ otId) >>> 0;

    const order = SUBSTRUCTURE_ORDERS[personality % 24];

    const growthIdx = order.indexOf('G');
    const growthOffset = pStart + 32 + growthIdx * SUBSTRUCTURE_SIZE;
    const decryptedGrowth0 = (view.getUint32(growthOffset, true) ^ key) >>> 0;
    const species_id = decryptedGrowth0 & 0x7FF;

    const miscIdx = order.indexOf('M');
    const miscOffset = pStart + 32 + miscIdx * SUBSTRUCTURE_SIZE;
    const miscWord2 = (view.getUint32(miscOffset + 8, true) ^ key) >>> 0;
    const decryptedMisc = (view.getUint32(miscOffset + 4, true) ^ key) >>> 0;
    const battleCountsWord = (view.getUint32(miscOffset + 12, true) ^ key) >>> 0;
    const { ko_count, total_turns } = decodeMonBattleCounts(battleCountsWord);

    const ability_num = (miscWord2 >> 29) & 3;
    const ivs: SaveIvs = {
      hp: decryptedMisc & 0x1f,
      atk: (decryptedMisc >> 5) & 0x1f,
      def: (decryptedMisc >> 10) & 0x1f,
      spe: (decryptedMisc >> 15) & 0x1f,
      spa: (decryptedMisc >> 20) & 0x1f,
      spd: (decryptedMisc >> 25) & 0x1f,
    };

    const level = data[pStart + 100];
    const hp = view.getUint16(pStart + 102, true);
    const max_hp = view.getUint16(pStart + 104, true);
    const nickname = decodeString(data.slice(pStart + 8, pStart + 20));

    if (species_id > 0) {
      const hiddenNatureModifier = (data[pStart + 18] >> 3) & 0x1f;
      party.push({
        personality,
        nickname,
        level,
        hp,
        max_hp,
        species_id,
        ability_num,
        nature: NATURES[(personality % 25) ^ hiddenNatureModifier],
        ivs,
        moves: readMoves(data, pStart, key, order),
        ko_count,
        total_turns,
      });
    }
  }

  const box: SaveBoxPokemon[] = [];
  const BOX_START_OFFSET = 4;
  const BOX_POKEMON_SIZE = 96;
  const TOTAL_BOXES = 8;
  const POKEMON_PER_BOX = 30;
  const FIRST_PC_BOX_SECTION = 5;

  // PokemonStorage has one header. Later sections continue at their original
  // byte offsets, including when one section is missing from a partial save.
  const storageData = new Uint8Array(BOX_START_OFFSET + TOTAL_BOXES * POKEMON_PER_BOX * BOX_POKEMON_SIZE);
  for (let offset = 0; offset < storageData.length; offset += SECTOR_DATA_SIZE) {
    const sectionOffset = sectionOffsets[FIRST_PC_BOX_SECTION + offset / SECTOR_DATA_SIZE];
    if (sectionOffset === undefined) continue;
    const chunkSize = Math.min(SECTOR_DATA_SIZE, storageData.length - offset);
    storageData.set(data.subarray(sectionOffset, sectionOffset + chunkSize), offset);
  }

  // Parse all boxes from the reassembled storage
  const storageView = new DataView(storageData.buffer, storageData.byteOffset, storageData.byteLength);
  for (let boxNum = 0; boxNum < TOTAL_BOXES; boxNum++) {
    for (let i = 0; i < POKEMON_PER_BOX; i++) {
      const pStart = BOX_START_OFFSET + (boxNum * POKEMON_PER_BOX + i) * BOX_POKEMON_SIZE;
      const firstSection = FIRST_PC_BOX_SECTION + Math.floor(pStart / SECTOR_DATA_SIZE);
      const lastSection = FIRST_PC_BOX_SECTION + Math.floor((pStart + BOX_POKEMON_SIZE - 1) / SECTOR_DATA_SIZE);
      if (sectionOffsets[firstSection] === undefined || sectionOffsets[lastSection] === undefined) continue;
      if ((storageData[pStart + 19] & 0x02) === 0) continue; // BoxPokemon.hasSpecies

      const personality = storageView.getUint32(pStart, true);
      const otId = storageView.getUint32(pStart + 4, true);
      const key = (personality ^ otId) >>> 0;
      const order = SUBSTRUCTURE_ORDERS[personality % 24];

      const growthIdx = order.indexOf('G');
      const growthOffset = pStart + 32 + growthIdx * SUBSTRUCTURE_SIZE;
      const decryptedGrowth0 = (storageView.getUint32(growthOffset, true) ^ key) >>> 0;
      const species_id = decryptedGrowth0 & 0x7FF;
      if (species_id === 0 || !(species_id in SPECIES_BY_ID) || !boxMonChecksumMatches(storageData, pStart, key)) continue;

      const miscIdx = order.indexOf('M');
      const miscOffset = pStart + 32 + miscIdx * SUBSTRUCTURE_SIZE;
      const miscWord2 = (storageView.getUint32(miscOffset + 8, true) ^ key) >>> 0;
      const decryptedMisc = (storageView.getUint32(miscOffset + 4, true) ^ key) >>> 0;
      const battleCountsWord = (storageView.getUint32(miscOffset + 12, true) ^ key) >>> 0;
      const { ko_count, total_turns } = decodeMonBattleCounts(battleCountsWord);

      const ability_num = (miscWord2 >> 29) & 3;
      const ivs: SaveIvs = {
        hp: decryptedMisc & 0x1f,
        atk: (decryptedMisc >> 5) & 0x1f,
        def: (decryptedMisc >> 10) & 0x1f,
        spe: (decryptedMisc >> 15) & 0x1f,
        spa: (decryptedMisc >> 20) & 0x1f,
        spd: (decryptedMisc >> 25) & 0x1f,
      };

      const nickname = decodeString(storageData.slice(pStart + 8, pStart + 20));
      const hiddenNatureModifier = (storageData[pStart + 18] >> 3) & 0x1f;
      box.push({
        personality,
        nickname,
        species_id,
        ability_num,
        nature: NATURES[(personality % 25) ^ hiddenNatureModifier],
        ivs,
        moves: readMoves(storageData, pStart, key, order),
        ko_count,
        total_turns,
      });
    }
  }

  let badge_count = 0;
  if (sectionOffsets[2] !== undefined) {
    badge_count = view.getUint16(sectionOffsets[2] + VAR_BADGE_COUNT_OFFSET, true);
  }

  // Parse trainer card wins from section 0 at the correct offset
  // Each 32-byte entry contains FOUR trainer records:
  // Each record: trainerId (2), hours (2), minutes (1), seconds (1), padding (2) = 8 bytes
  const TRAINER_CARD_WINS_SECTION0_OFFSET = 0xA68;
  const trainer_card_wins: TrainerCardWin[] = [];
  let most_recent_loss: TrainerCardWin | null = null;

  // Track overall boss fight index for gym leaders to assign version numbers
  let bossFightIndex = 0;
  const gymLeaderIds = [265, 855, 266, 267, 268, 269, 270, 271, 272, 601, 34]; // Roxanne, Viola, Brawly, Wattson, Flannery, Norman, Winona, Tate & Liza, Juan & Wallace, Maxie, Archie

  // Use a Set to track seen entries and prevent duplicates
  const seenEntries = new Set<string>();

  if (sectionOffsets[0] !== undefined) {
    const baseOffset = sectionOffsets[0] + TRAINER_CARD_WINS_SECTION0_OFFSET;

    for (let i = 0; i < TRAINER_CARD_WINS_MAX; i++) {
      const entryOffset = baseOffset + i * 32; // 32 bytes per entry (4 records)

      // Parse all 4 records in the entry
      for (let j = 0; j < 4; j++) {
        const recordOffset = entryOffset + j * 8;
        const trainerId = view.getUint16(recordOffset, true);
        const hours = view.getUint16(recordOffset + 2, true);
        const minutes = data[recordOffset + 4];
        const seconds = data[recordOffset + 5];

        const isLoss = (trainerId & 0x8000) !== 0;
        const actualTrainerId = trainerId & 0x7FFF;


        // Skip entries with zero time (invalid/empty entries)
        if (hours === 0 && minutes === 0 && seconds === 0) {
          continue;
        }

        // Create a unique key for this entry to detect duplicates
        const entryKey = `${actualTrainerId}-${hours}-${minutes}-${seconds}-${isLoss}`;
        if (seenEntries.has(entryKey)) {
          continue;
        }
        seenEntries.add(entryKey);

        // Assign version number based on overall boss fight index for gym leaders
        let version: number | undefined;
        if (gymLeaderIds.includes(actualTrainerId)) {
          bossFightIndex++;
          version = bossFightIndex;
        }

        trainer_card_wins.push({
          trainer_id: actualTrainerId,
          hours,
          minutes,
          seconds,
          is_loss: isLoss,
          version,
        });
        if (isLoss) most_recent_loss = trainer_card_wins[trainer_card_wins.length - 1];
      }
    }
  }

  const most_recent_loss_name = most_recent_loss ? getTrainerNameById(most_recent_loss.trainer_id) : null;

  // Read playerFaintCounter
  // Differential analysis shows consistent pattern: activeSlot.slotOffset + 0x0d08
  let player_faint_counter: number | null = null;
  const playerFaintCounterOffset = activeSlot.slotOffset + 0x0d08;
  if (data.length > playerFaintCounterOffset) {
    player_faint_counter = data[playerFaintCounterOffset];
  }

  return { trainer_name, money, badge_count, map_name, party, box, daycare_occupied, trainer_card_wins, most_recent_loss, most_recent_loss_name, player_faint_counter, encryptionKey };
}

// Mapping of trainer IDs to trainer names (for boss trainers)
const MAP_SEGMENT_PATCHES: Array<[string, string]> = [
  ['MrBrineys', "Mr. Briney's"],
  ['PokemonCenter', 'Pokémon Center'],
  ['PokemonLeague', 'Pokémon League'],
  ['MtChimney', 'Mt. Chimney'],
  ['MtPyre', 'Mt. Pyre'],
  ['Brendans', "Brendan's"],
  ['Mays', "May's"],
  ['Wallys', "Wally's"],
  ['Stevens', "Steven's"],
  ['Brandons', "Brandon's"],
  ['Lucys', "Lucy's"],
  ['Drakes', "Drake's"],
  ['Spensers', "Spenser's"],
  ['Sidneys', "Sidney's"],
  ['Tuckers', "Tucker's"],
  ['Glacias', "Glacia's"],
  ['Phoebes', "Phoebe's"],
  ['Lanettes', "Lanette's"],
  ['Brineys', "Briney's"],
  ['Wandas', "Wanda's"],
  ['Cutters', "Cutter's"],
  ['Scotts', "Scott's"],
  ['WinstreFamilys', "Winstrate Family's"],
  ['FossilManiacs', "Fossil Maniac's"],
  ['OldLadys', "Old Lady's"],
  ['Misters', 'Mr.'],
];

// Floor markers ("1F", "B1F") and room variants ("2R", "4P") are kept as-is
// rather than having the camel split shatter them into separate letters.
const MAP_SEGMENT_KEEP = /^[B]?[1-6]?F$|^[1-9][PR]$/;

function formatMapSegment(seg: string): string {
  if (MAP_SEGMENT_KEEP.test(seg)) return seg;
  let s = seg;
  for (const [from, to] of MAP_SEGMENT_PATCHES) s = s.split(from).join(to);
  s = s
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/([A-Za-z])(\d)/g, '$1 $2');
  s = s.replace(/\bOf\b/g, 'of');
  return s.trim();
}

export function formatMapName(raw: string): string {
  if (!raw) return raw;
  if (/^Unknown Map \(.*\)$/.test(raw)) return 'Unknown';
  return raw
    .split('_')
    .map(formatMapSegment)
    .filter(Boolean)
    .join(' ');
}
