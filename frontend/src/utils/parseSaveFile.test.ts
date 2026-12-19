import { FOOTER_OFFSET, NUM_SECTIONS, SECTION_SIZE, SIGNATURE, parseSaveFile, readLiveEnemyParty } from './parseSaveFile';

describe('daycare occupancy in Blitz saves', () => {
  it.each([[null, false], [0, true], [1, false]])('reports occupancy for stored slot %s as %s', (slot, occupied) => {
    const bytes = new Uint8Array(SECTION_SIZE * NUM_SECTIONS);
    const view = new DataView(bytes.buffer);
    const sectionStart = (section: number) => ((section + 5) % NUM_SECTIONS) * SECTION_SIZE;
    for (let section = 0; section < NUM_SECTIONS; section++) {
      const footer = sectionStart(section) + FOOTER_OFFSET;
      view.setUint16(footer, section, true);
      view.setUint32(footer + 4, SIGNATURE, true);
      view.setUint32(footer + 8, 1, true);
    }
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
