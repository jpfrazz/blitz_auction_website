import { getMiniIconCandidates } from './miniIconCandidates';

describe('getMiniIconCandidates', () => {
  it('falls back to the base icon for regional forms without their own file', () => {
    expect(getMiniIconCandidates('Wooper', 'Paldea')).toEqual(['wooper-paldea', 'wooper']);
    expect(getMiniIconCandidates('Voltorb', 'Hisui')).toEqual(['voltorb-hisui', 'voltorb']);
    expect(getMiniIconCandidates('Vulpix', 'Alola')).toEqual(['vulpix-alola', 'vulpix']);
  });

  it('keeps form-specific icons as the first candidate', () => {
    expect(getMiniIconCandidates('Rotom', 'Heat')[0]).toBe('rotom-heat');
    expect(getMiniIconCandidates('Castform-Sunny', 'Sunny')[0]).toBe('castform-sunny');
    expect(getMiniIconCandidates('Ninetales-Alola', 'Alola')[0]).toBe('ninetales-alola');
  });

  it('preserves the combined Plusle and Minun icon', () => {
    expect(getMiniIconCandidates('Plusle and Minun', '')).toEqual([
      'plusle and minun',
      'plusle',
    ]);
  });

  it('resolves apostrophes and mega forms to real icon files', () => {
    expect(getMiniIconCandidates("Farfetch'd", 'Galar')).toEqual(['farfetch\'d']);
    expect(getMiniIconCandidates('Mega Aggron', 'Mega')).toEqual([
      'mega aggron',
      'aggron-mega',
    ]);
  });
});
