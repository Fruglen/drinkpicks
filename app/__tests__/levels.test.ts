import { bottleA11yLabel, bucketFor, clampLevel, statusText } from '@/lib/levels';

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
