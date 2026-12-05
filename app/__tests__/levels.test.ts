import { bottleA11yLabel, bucketFor, clampLevel, isCountKind, leftOf, levelHeadline, levelOf, statusText } from '@/lib/levels';

describe('levels', () => {
  it('buckets', () => {
    expect(bucketFor(0)).toBe('empty');
    expect(bucketFor(0.15)).toBe('low');
    expect(bucketFor(0.25)).toBe('half');
    expect(bucketFor(0.6)).toBe('half');
    expect(bucketFor(0.75)).toBe('full');
  });
  it('status text matches the prototype', () => {
    expect(statusText(0)).toBe('Empty');
    expect(statusText(0.15)).toBe('Low · 15%');
    expect(statusText(1)).toBe('Full');
    expect(statusText(0.6)).toBe('60% left');
  });
  it('clamps', () => {
    expect(clampLevel(2)).toBe(1);
    expect(clampLevel(-1)).toBe(0);
    expect(clampLevel(NaN)).toBe(0);
  });
  it('VoiceOver label', () => {
    expect(bottleA11yLabel('Rémy Martin 1738', 'Cognac', 0.15)).toBe('Rémy Martin 1738, cognac, 15 percent left, low');
  });
});

describe('beer packs are counted, not measured', () => {
  it('turns cans left into a level and back', () => {
    for (const pack of [1, 4, 6, 12, 18, 24, 30]) {
      for (let n = 0; n <= pack; n++) expect(leftOf(levelOf(n, pack), pack)).toBe(n);
    }
  });
  it('says how many are left', () => {
    expect(statusText(levelOf(12, 12), 12)).toBe('Full pack');
    expect(statusText(levelOf(8, 12), 12)).toBe('8 left');
    expect(statusText(levelOf(2, 12), 12)).toBe('Low · 2 left');
    expect(statusText(0, 12)).toBe('None left');
    expect(levelHeadline(levelOf(5, 6), 6)).toBe('5 of 6 left');
    expect(bottleA11yLabel('Heineken', 'Beer', levelOf(8, 12), 12)).toBe('Heineken, beer, 8 of 12 left');
  });
  it('knows which kinds come in packs', () => {
    expect(isCountKind('Beer')).toBe(true);
    expect(isCountKind('Seltzer')).toBe(true);
    expect(isCountKind('Whiskey')).toBe(false);
  });
});
