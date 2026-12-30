/** @jest-environment node */
import type { BarItem, Party } from '@/data/types';
import { barWrapped, wrappedLines, wrappedSeason, wrappedSentence, wrappedYear } from '@/lib/bar-wrapped';

function item(p: Partial<BarItem> & { id: string; name: string; category: string; addedAt: string }): BarItem {
  return {
    catalogId: null, level: 1, packSize: null, sizeMl: 750, status: 'full', boughtAtStore: null, pricePaid: null, imageUri: null, rating: null, notes: null,
    isSample: false, visibleToFriends: false, updatedAt: p.addedAt, location: null, ...p,
  } as BarItem;
}
function party(p: Partial<Party> & { id: string; dateTime: string }): Party {
  return {
    title: 'Party', place: null, hostId: null, hostName: null, isMine: true, guestCount: 0, guestsOnlyList: false, isSample: false, kind: 'other',
    kindLabel: null, crowd: null, likes: [], shareToken: null, remoteId: null, publishedAt: null, createdAt: p.dateTime, ...p,
  } as Party;
}

const NOW = new Date('2026-12-30T15:00:00Z');

describe('Bar Wrapped', () => {
  const bar = [
    item({ id: 'old', name: 'Jameson', category: 'Whiskey', addedAt: '2025-11-02T10:00:00Z' }),
    item({ id: 'a', name: 'Buffalo Trace', category: 'Whiskey', addedAt: '2026-02-10T10:00:00Z', rating: 4 }),
    item({ id: 'b', name: 'Don Julio Blanco', category: 'Tequila', addedAt: '2026-05-04T10:00:00Z', rating: 5 }),
    item({ id: 'c', name: 'Casamigos Reposado', category: 'Tequila', addedAt: '2026-05-20T10:00:00Z' }),
    item({ id: 'd', name: 'Hendrick’s', category: 'Gin', addedAt: '2026-09-01T10:00:00Z' }),
    item({ id: 's', name: 'Sample', category: 'Rum', addedAt: '2026-03-01T10:00:00Z', isSample: true }),
  ];
  const parties = [
    party({ id: 'p1', dateTime: '2026-05-23T23:00:00Z', guestCount: 12, title: 'Cinco' }),
    party({ id: 'p2', dateTime: '2026-07-04T23:00:00Z', guestCount: 20, title: 'Fourth' }),
    party({ id: 'p3', dateTime: '2026-08-01T23:00:00Z', isMine: false }),
    party({ id: 'future', dateTime: '2026-12-31T23:00:00Z', guestCount: 30 }),
    party({ id: 'last-year', dateTime: '2025-12-31T23:00:00Z', guestCount: 8 }),
  ];
  const w = barWrapped(bar, parties, 2026, NOW);

  it('counts only this year, only real bottles, only parties that happened', () => {
    expect(w.added).toBe(4);
    expect(w.hosted).toBe(2);
    expect(w.guests).toBe(32);
    expect(w.attended).toBe(1);
    expect(w.biggest?.id).toBe('p2');
  });

  it('finds new kinds, the top kind, the top rated bottle and the busiest month', () => {
    expect(w.newKinds).toEqual(['Tequila', 'Gin']);
    expect(w.topKind).toEqual({ kind: 'Tequila', count: 2 });
    expect(w.topRated?.name).toBe('Don Julio Blanco');
    expect(w.busiestMonth).toBe('May');
    expect(w.hasStory).toBe(true);
  });

  it('writes plain lines with no drinking amounts', () => {
    const text = wrappedSentence(w);
    expect(text).toBe("Your 2026 at the bar: 4 bottles added to your bar, 2 new kinds, like Tequila and Gin, 2 parties hosted, 32 guests welcomed and 1 friend's party.");
    expect(text).not.toMatch(/drank|poured|shots?|drink more|streak/i);
    expect(wrappedLines(w)).toHaveLength(5);
  });

  it('has nothing to say for an empty year', () => {
    const empty = barWrapped([], [], 2026, NOW);
    expect(empty.hasStory).toBe(false);
    expect(wrappedSentence(empty)).toBe('Nothing on your bar from 2026 yet.');
  });

  it('wraps last year in January and shows on My Bar in December and January only', () => {
    expect(wrappedYear(new Date(2027, 0, 5))).toBe(2026);
    expect(wrappedYear(new Date(2026, 11, 30))).toBe(2026);
    expect(wrappedSeason(new Date(2026, 11, 1))).toBe(true);
    expect(wrappedSeason(new Date(2027, 0, 31))).toBe(true);
    expect(wrappedSeason(new Date(2027, 1, 1))).toBe(false);
  });
});
