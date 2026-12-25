import { Pokemon } from '../../types';
import {
  buildHallOfFameTeam,
  displayPokemonName,
  hallOfFameTeamToTexts,
} from './HallOfFameTeamEditor';

const pokemonList = [
  { id: 25, name: 'Pikachu' },
  { id: 133, name: 'Eevee' },
] as Pokemon[];

test('pads a stored Hall of Fame team into six editable slots', () => {
  const texts = hallOfFameTeamToTexts([{ name: 'Pikachu', icon: 'pikachu' }]);

  expect(texts).toEqual(['Pikachu', '', '', '', '', '']);
});

test('builds a submission team from non-empty slots with canonical names', () => {
  const texts = ['pikachu', '', 'Eevee', '', '', ''];

  const team = buildHallOfFameTeam(texts, pokemonList);

  expect(team.map((mon) => mon.name)).toEqual(['Pikachu', 'Eevee']);
  expect(team[0].icon).toBe('pikachu');
});

test('keeps KO counts from the stored team when rewriting the slots', () => {
  const previous = [
    { name: 'Pikachu', icon: 'pikachu', ko_count: 123 },
    { name: 'Eevee', icon: 'eevee', ko_count: 45 },
  ];
  const texts = ['Eevee', '', 'Pikachu', '', '', ''];

  const team = buildHallOfFameTeam(texts, pokemonList, previous);

  expect(team.map((mon) => [mon.name, mon.ko_count])).toEqual([
    ['Eevee', 45],
    ['Pikachu', 123],
  ]);
});

test('displayPokemonName includes regional form suffixes', () => {
  expect(displayPokemonName({ name: 'Decidueye', form: 'Hisui' } as Pokemon)).toBe('Decidueye-Hisui');
  expect(displayPokemonName({ name: 'Raichu', form: 'Alola' } as Pokemon)).toBe('Raichu-Alola');
});

test('displayPokemonName keeps mega names that already include the form', () => {
  expect(displayPokemonName({ name: 'Mega Chimecho', form: 'Mega' } as Pokemon)).toBe('Mega Chimecho');
  expect(displayPokemonName({ name: 'Charizard-Mega_X', form: 'Mega X' } as Pokemon)).toBe('Charizard-Mega_X');
  expect(displayPokemonName({ name: 'Mega Raichu X', form: 'Mega X' } as Pokemon)).toBe('Mega Raichu X');
});

test('buildHallOfFameTeam resolves regional form display names', () => {
  const regionalList = [
    { id: 724, name: 'Decidueye', form: '' },
    { id: 724, name: 'Decidueye', form: 'Hisui' },
  ] as Pokemon[];

  const team = buildHallOfFameTeam(['Decidueye-Hisui', 'Decidueye', '', '', '', ''], regionalList);

  expect(team.map((mon) => mon.name)).toEqual(['Decidueye-Hisui', 'Decidueye']);
  expect(team[0].icon).toBe('decidueye-hisui');
  expect(team[1].icon).toBe('decidueye');
});
