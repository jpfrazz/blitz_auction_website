import { readLiveEnemyParty } from './parseSaveFile';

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
