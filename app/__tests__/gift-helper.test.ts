/** @jest-environment node */
import type { FriendBottle } from '@/data/types';
import { favoriteKind, giftIdeas } from '@/lib/gift-helper';

const b = (name: string, category: string, level = 1): FriendBottle => ({ name, category, level });

describe('host gift helper', () => {
  const bar = [
    b('Buffalo Trace', 'Whiskey', 0.1),
    b("Maker's Mark", 'Whiskey'),
    b('Jameson', 'Whiskey', 0),
    b('Macallan 12', 'Whiskey'),
    b('Tonic', 'Mixer', 0),
    b('Heineken 0.0', 'Non-alcoholic'),
    b("Tito's", 'Vodka'),
  ];

  it('finds the kind they collect, ignoring mixers', () => {
    expect(favoriteKind(bar)).toEqual({ kind: 'Whiskey', count: 4 });
    expect(favoriteKind([b('Tonic', 'Mixer')])).toBeNull();
  });

  it('puts empty and low favorites first, then a step up they do not have', () => {
    const ideas = giftIdeas({ name: 'Ana', bar });
    expect(ideas.slice(0, 2).map((i) => [i.name, i.reason])).toEqual([
      ['Jameson', 'refill'],
      ['Buffalo Trace', 'refill'],
    ]);
    const steps = ideas.filter((i) => i.reason === 'next-step').map((i) => i.name);
    expect(steps).toContain('Lagavulin 16');
    expect(steps).not.toContain('Macallan 12');
    expect(ideas.some((i) => i.name === 'Tonic')).toBe(false);
    expect(ideas.length).toBeLessThanOrEqual(6);
  });

  it('never repeats a bottle and never mentions prices or stores', () => {
    const ideas = giftIdeas({ name: 'Ana', bar }, 20);
    const names = ideas.map((i) => i.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
    for (const i of ideas) expect(i.why).not.toMatch(/\$|price|deal|store|buy/i);
  });

  it('works for an empty bar', () => {
    expect(giftIdeas({ name: 'Sam', bar: [] })).toEqual([]);
  });
});
