import { computeDraftRmv } from './draftRmv';

const prices = new Map([
  ['Pikachu', 1000],
  ['Charizard', 5000],
  ['Mewtwo', 9000],
]);

const drafted = (name: string, action: 'PICK' | 'BAN' | 'LEFTOVER' | null) =>
  ({ name, form: '', action }) as any;

describe('computeDraftRmv', () => {
  test('auction drafts count every won Pokemon', () => {
    const team = {
      draft_type: 'auction',
      pokemon_drafted: [drafted('Pikachu', null), drafted('Charizard', null)],
    } as any;

    expect(computeDraftRmv(team, prices)).toBe(6000);
  });

  test('1v1 drafts count only picked Pokemon', () => {
    const team = {
      draft_type: '1v1',
      pokemon_drafted: [
        drafted('Pikachu', 'PICK'),
        drafted('Charizard', 'BAN'),
        drafted('Mewtwo', 'LEFTOVER'),
      ],
    } as any;

    expect(computeDraftRmv(team, prices)).toBe(1000);
  });

  test('booster drafts ignore banned Pokemon', () => {
    const picks = Array.from({ length: 8 }, () => drafted('Pikachu', 'PICK'));
    const team = {
      draft_type: 'booster',
      pokemon_drafted: [
        ...picks,
        drafted('Charizard', 'BAN'),
        drafted('Mewtwo', 'BAN'),
      ],
    } as any;

    // Eight picks at 1,000 each; the two bans would have added 14,000.
    expect(computeDraftRmv(team, prices)).toBe(8000);
  });

  test('booster drafts ignore leftovers and unpriced Pokemon', () => {
    const team = {
      draft_type: 'booster',
      pokemon_drafted: [
        drafted('Pikachu', 'PICK'),
        drafted('Charizard', 'LEFTOVER'),
        drafted('MissingNo', 'PICK'),
      ],
    } as any;

    expect(computeDraftRmv(team, prices)).toBe(1000);
  });
});
