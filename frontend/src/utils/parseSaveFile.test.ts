import { FOOTER_OFFSET, NUM_SECTIONS, SECTION_SIZE, SIGNATURE, parseSaveFile, readLiveEnemyParty } from './parseSaveFile';

const sectionStart = (section: number) => ((section + 5) % NUM_SECTIONS) * SECTION_SIZE;

function makeSave() {
  const bytes = new Uint8Array(SECTION_SIZE * NUM_SECTIONS);
  const view = new DataView(bytes.buffer);
  for (let section = 0; section < NUM_SECTIONS; section++) {
    const footer = sectionStart(section) + FOOTER_OFFSET;
    view.setUint16(footer, section, true);
    view.setUint32(footer + 4, SIGNATURE, true);
    view.setUint32(footer + 8, 1, true);
  }
  return { bytes, view };
}

describe('daycare occupancy in Blitz saves', () => {
  it.each([[null, false], [0, true], [1, false]])('reports occupancy for stored slot %s as %s', (slot, occupied) => {
    const { bytes, view } = makeSave();
    if (slot !== null) {
      const start = sectionStart(3) + (slot === 0 ? 0xe3c : 0xed8);
      const personality = 18; // MGAE puts growth in the second substructure.
      const otId = 123;
      view.setUint32(start, personality, true);
      view.setUint32(start + 4, otId, true);
      view.setUint32(start + 48, 25 ^ personality ^ otId, true);
    }

    expect(parseSaveFile(bytes, {}, new Map()).daycare_occupied).toBe(occupied);
  });
});

describe('PC storage in Blitz saves', () => {
  it('reads boxed Pokémon across section boundaries and rejects a corrupt slot', () => {
    const { bytes, view } = makeSave();
    const storage = new Uint8Array(3968 * 3);
    const pc = new DataView(storage.buffer);
    const putMon = (slot: number, species: number, checksum: number) => {
      const start = 4 + slot * 96;
      pc.setUint32(start, 24, true);
      pc.setUint32(start + 4, 23, true);
      pc.setUint8(start + 19, 2);
      pc.setUint16(start + 28, checksum, true);
      // Personality 24 uses GAEM. Only the growth word is nonzero after decoding.
      for (let offset = 32; offset < 96; offset += 4) pc.setUint32(start + offset, 24 ^ 23, true);
      pc.setUint32(start + 32, species ^ 24 ^ 23, true);
    };
    putMon(41, 25, 25);
    putMon(42, 885, 0);
    putMon(83, 133, 133);
    for (let chunk = 0; chunk < 3; chunk++) {
      bytes.set(storage.subarray(chunk * 3968, (chunk + 1) * 3968), sectionStart(5 + chunk));
    }

    const parseSpecies = () => parseSaveFile(bytes, {}, new Map()).box.map((mon) => mon.species_id);
    expect(parseSpecies()).toEqual([25, 133]);

    view.setUint32(sectionStart(6) + FOOTER_OFFSET + 4, 0, true);
    expect(parseSpecies()).toEqual([133]);
  });
});

describe('readLiveEnemyParty', () => {
  it('reads the party at the linked gEnemyParty EWRAM address', () => {
    const partyOffset = 0x2eae8;
    const slotSize = 116;
    const bytes = new Uint8Array(partyOffset + slotSize * 6);
    const view = new DataView(bytes.buffer);
    const personality = 1;
    const otId = 2;
    const key = personality ^ otId;
    const slotOffset = partyOffset;

    view.setUint32(slotOffset, personality, true);
    view.setUint32(slotOffset + 4, otId, true);
    view.setUint32(slotOffset + 32, 25 ^ key, true);
    view.setUint8(slotOffset + 100, 5);
    view.setUint16(slotOffset + 102, 20, true);
    view.setUint16(slotOffset + 104, 25, true);

    const party = readLiveEnemyParty(bytes, 0);

    expect(party).toHaveLength(1);
    expect(party[0].species_id).toBe(25);
    expect(party[0].max_hp).toBe(25);
  });
});
