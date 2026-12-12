import { createResolveMetadata, getEnemyIconName, getIconName } from './speciesUtils';

it('resolves Porygon-Z as its own evolution even when only Porygon metadata is available', () => {
  const catalog = new Map([
    [137, [{ name: 'Porygon' }]],
    [474, [{ name: 'Porygon Z', ability1: 'Adaptability' }]],
  ]);
  expect(createResolveMetadata(catalog, {})(474)).toMatchObject({
    name: 'Porygon-Z', ability1: 'Adaptability', pokedex_id: 474,
  });
  catalog.delete(474);
  expect(createResolveMetadata(catalog, {})(474).name).toBe('Porygon-Z');
  expect(createResolveMetadata(catalog, {})(137).name).toBe('Porygon');
});

describe('getEnemyIconName', () => {
  it('keeps the regular Ninetales-Alola sprite for Glacia', () => {
    expect(getIconName('Ninetales-Alola', 962)).toBe('ninetales-alola');
    expect(getEnemyIconName('Ninetales-Alola', 962)).toBe('ninetales-alola');
    // A nickname shouldn't change the form-specific icon.
    expect(getEnemyIconName('Snowy', 962)).toBe('ninetales-alola');
  });

  it('still uses the enemies folder Ninetales for Flannery', () => {
    expect(getEnemyIconName('Ninetales', 38)).toBe('enemies/ninetales');
  });

  it('still overrides the other enemy-only lines', () => {
    expect(getEnemyIconName('Vulpix', 37)).toBe('enemies/vulpix');
    expect(getEnemyIconName('Zorua-Hisui', 1002)).toBe('enemies/zorua');
    expect(getEnemyIconName('Zoroark-Hisui', 1003)).toBe('enemies/zoroark');
  });
});
