/** @jest-environment node */
import * as repo from '@/data/repos';
import type { BarItem, LevelReading } from '@/data/types';
import { barStats, goingOff, goingOffLine, holidayReminders, holidays, openedAt, pairingsFor, pouredFrom, shelfLifeDays } from '@/lib/bar-insights';
import { rideTime, rideUrl } from '@/lib/links';
import { PARTY_THEMES, themeItems } from '@/lib/party-themes';
import { wishlistMessage } from '@/lib/share-text';
import { memoryDb } from './helpers/memory-db';

const DAY = 86_400_000;
const T0 = Date.parse('2026-12-01T20:00:00Z');
const iso = (ms: number) => new Date(ms).toISOString();

function item(p: Partial<BarItem> & { id: string; name: string; category: string }): BarItem {
  return {
    level: 1, packSize: null, sizeMl: 750, boughtAtStore: null, pricePaid: null, imageUri: null, rating: null, notes: null,
    isSample: false, visibleToFriends: false, addedAt: iso(T0), updatedAt: iso(T0), ...p,
  } as BarItem;
}
const reading = (barItemId: string, level: number, at: number): LevelReading => ({ id: `${barItemId}-${at}`, barItemId, level, source: 'tap', createdAt: iso(at) });

describe('bar stats', () => {
  it('adds up every pour and ignores refills', () => {
    expect(pouredFrom([{ level: 1, createdAt: 'a' }, { level: 0.6, createdAt: 'b' }, { level: 1, createdAt: 'c' }, { level: 0.5, createdAt: 'd' }])).toBeCloseTo(0.9);
  });

  it('counts bottles, kinds, prices, the favorite and the most poured', () => {
    const bar = [
      item({ id: 'a', name: 'Buffalo Trace', category: 'Whiskey', pricePaid: 30, rating: 4 }),
      item({ id: 'b', name: "Tito's", category: 'Vodka', pricePaid: 20.5, rating: 5 }),
      item({ id: 'c', name: 'Jameson', category: 'Whiskey' }),
    ];
    const readings = [reading('a', 1, T0), reading('a', 0.2, T0 + DAY), reading('c', 1, T0), reading('c', 0.9, T0 + DAY)];
    const s = barStats(bar, readings);
    expect(s.bottles).toBe(3);
    expect(s.kinds).toEqual([{ kind: 'Whiskey', count: 2 }, { kind: 'Vodka', count: 1 }]);
    expect(s.paid).toBe(50.5);
    expect(s.paidCount).toBe(2);
    expect(s.favorite?.id).toBe('b');
    expect(s.mostPoured.map((p) => p.item.id)).toEqual(['a', 'c']);
  });

  it('says nothing about price when none was typed', () => {
    expect(barStats([item({ id: 'a', name: 'X', category: 'Gin' })], []).paid).toBeNull();
  });
});

describe('opened bottles that go off', () => {
  it('knows which drinks go off once opened', () => {
    expect(shelfLifeDays('Whiskey', 'Buffalo Trace')).toBeNull();
    expect(shelfLifeDays('Wine', 'Cabernet')).toBe(5);
    expect(shelfLifeDays('Wine', 'Tawny Port')).toBe(28);
    expect(shelfLifeDays('Champagne')).toBe(3);
    expect(shelfLifeDays('Liqueur', "Baileys Irish Cream")).toBe(180);
  });

  it('dates the opening from the first reading below full', () => {
    expect(openedAt([{ level: 1, createdAt: 'a' }, { level: 0.8, createdAt: 'b' }, { level: 0.5, createdAt: 'c' }])).toBe('b');
    expect(openedAt([{ level: 1, createdAt: 'a' }])).toBeNull();
  });

  it('lists opened wine close to its best-by, most urgent first, and skips spirits and empties', () => {
    const bar = [
      item({ id: 'w', name: 'Pinot Noir', category: 'Wine', level: 0.5 }),
      item({ id: 'p', name: 'Prosecco', category: 'Sparkling', level: 0.4 }),
      item({ id: 'x', name: 'Bourbon', category: 'Whiskey', level: 0.5 }),
      item({ id: 'e', name: 'Merlot', category: 'Wine', level: 0 }),
    ];
    const r = [reading('w', 1, T0), reading('w', 0.5, T0 + DAY), reading('p', 0.4, T0), reading('x', 0.5, T0), reading('e', 0.5, T0)];
    const soon = goingOff(bar, r, T0 + 4 * DAY);
    expect(soon.map((s) => s.item.id)).toEqual(['p', 'w']);
    expect(goingOffLine(soon[0])).toMatch(/Past its best/);
    expect(goingOffLine({ daysLeft: 2 })).toBe('Best within 2 days.');
  });
});

describe('food pairing', () => {
  it('always has three ideas', () => {
    expect(pairingsFor('Tequila', 'Don Julio Blanco')).toContain('Street tacos');
    expect(pairingsFor('Whiskey', 'Laphroaig 10')).toContain('Smoked salmon');
    expect(pairingsFor('Other', 'Mystery')).toHaveLength(3);
  });
});

describe('holidays', () => {
  it('puts the Super Bowl on the second Sunday of February', () => {
    const sb = holidays(2027).find((h) => h.id === 'super_bowl')!.date;
    expect(sb.getDay()).toBe(0);
    expect(sb.getMonth()).toBe(1);
    expect(sb.getDate()).toBeGreaterThanOrEqual(8);
    expect(sb.getDate()).toBeLessThanOrEqual(14);
  });

  it('reminds a week ahead at 6 PM, only in the future', () => {
    const r = holidayReminders(new Date(2026, 11, 5, 12));
    expect(r[0].holiday.id).toBe('new_years');
    expect(r[0].at.getDate()).toBe(24);
    expect(r[0].at.getHours()).toBe(18);
    expect(r.every((x) => x.at.getTime() > new Date(2026, 11, 5, 12).getTime())).toBe(true);
    expect(r).toHaveLength(3);
  });
});

describe('ride home', () => {
  it('shows from an hour before the party to the next morning', () => {
    const start = '2026-12-31T21:00:00Z';
    const s = Date.parse(start);
    expect(rideTime(start, s - 2 * 3_600_000)).toBe(false);
    expect(rideTime(start, s - 30 * 60_000)).toBe(true);
    expect(rideTime(start, s + 13 * 3_600_000)).toBe(true);
    expect(rideTime(start, s + 15 * 3_600_000)).toBe(false);
  });
  it('opens Uber and Lyft over https', () => {
    expect(rideUrl('uber')).toMatch(/^https:\/\/m\.uber\.com\//);
    expect(rideUrl('lyft')).toMatch(/^https:\/\/lyft\.com\//);
  });
});

describe('party themes', () => {
  it('every theme has a drink without alcohol', () => {
    for (const t of PARTY_THEMES) expect(t.drinks.some((d) => d.category === 'Non-alcoholic')).toBe(true);
  });
  it('uses shelf bottles and skips drinks already listed', () => {
    const game = PARTY_THEMES.find((t) => t.id === 'game')!;
    const bar = [item({ id: 'bt', name: 'Buffalo Trace Bourbon', category: 'Whiskey', level: 0.8 })];
    const add = themeItems(game, bar, ['IPA']);
    expect(add.find((a) => a.barItemId === 'bt')).toMatchObject({ name: 'Buffalo Trace Bourbon', source: 'from_bar' });
    expect(add.some((a) => a.name === 'IPA')).toBe(false);
    expect(add.filter((a) => a.source === 'needed').map((a) => a.name)).toEqual(['Light beer', 'Hard seltzer', 'Soda']);
  });
});

describe('wishlist message', () => {
  it('lists each bottle once', () => {
    expect(wishlistMessage(['Aperol', ' Aperol', 'Hennessy VS'])).toBe('Bottles on my Drinkpicks wishlist (2):\n• Aperol\n• Hennessy VS\n\nGift ideas, if you ever need one.');
    expect(wishlistMessage([])).toBe('');
  });
});

describe('cloud backup data', () => {
  it('round-trips the bar and parties, leaves out samples and this phone\'s keys', async () => {
    const db = await memoryDb();
    const own = await repo.addBarItem(db, { name: 'Hennessy VS', category: 'Cognac', level: 0.7 });
    await repo.addBarItem(db, { name: 'Sample Gin', category: 'Gin', isSample: true });
    await repo.setLevel(db, own.id, 0.5);
    await repo.createParty(db, { title: 'Game Night', dateTime: iso(T0), place: null, hostName: 'Me', isMine: true, guestCount: 8, kind: 'game_night', kindLabel: null } as never);
    await repo.kvSet(db, 'analytics_install_id', 'phone-1');

    const { data, bottles } = await repo.backupData(db);
    expect(bottles).toBe(1);
    expect(data.kv).toBeUndefined();

    const other = await memoryDb();
    await repo.kvSet(other, 'analytics_install_id', 'phone-2');
    expect(await repo.restoreData(other, JSON.parse(JSON.stringify(data)))).toBe(1);
    const bar = await repo.listBar(other);
    expect(bar.map((b) => b.name)).toEqual(['Hennessy VS']);
    expect(bar[0].level).toBe(0.5);
    expect((await repo.listParties(other)).map((p) => p.title)).toEqual(['Game Night']);
    expect(await repo.kvGet(other, 'analytics_install_id')).toBe('phone-2');
  });

  it('refuses something that is not a Drinkpicks backup', async () => {
    const db = await memoryDb();
    await expect(repo.restoreData(db, { app: 'Other' })).rejects.toThrow();
  });
});

describe('monthly report', () => {
  const { monthReport } = jest.requireActual('@/lib/bar-insights') as typeof import('@/lib/bar-insights');
  const bar = [
    { category: 'Whiskey', addedAt: '2026-10-02T12:00:00', isSample: false },
    { category: 'Whiskey', addedAt: '2026-11-05T12:00:00', isSample: false },
    { category: 'Gin', addedAt: '2026-11-20T12:00:00', isSample: false },
    { category: 'Rum', addedAt: '2026-11-21T12:00:00', isSample: true },
    { category: 'Tequila', addedAt: '2026-12-04T12:00:00', isSample: false },
  ];
  const parties = [
    { dateTime: '2026-11-14T20:00:00', isMine: true, isSample: false },
    { dateTime: '2026-11-15T20:00:00', isMine: false, isSample: false },
    { dateTime: '2026-12-02T20:00:00', isMine: true, isSample: false },
  ];

  test('first days of a month look back at the month before', () => {
    expect(monthReport(bar, parties, new Date('2026-12-02T09:00:00'))).toEqual({ month: 'November', past: true, added: 2, newKinds: ['Gin'], hosted: 1 });
  });

  test('later in the month it shows the month so far', () => {
    expect(monthReport(bar, parties, new Date('2026-12-10T09:00:00'))).toEqual({ month: 'December', past: false, added: 1, newKinds: ['Tequila'], hosted: 1 });
  });
});

describe('host badges', () => {
  const { hostBadges } = jest.requireActual('@/lib/host-badges') as typeof import('@/lib/host-badges');
  test('earned first, then closest; no badge counts drinking', () => {
    const b = hostBadges({ hosted: 1, biggestParty: 8, zeroProofParties: 0, kindsHosted: 1, bottles: 4, kinds: 3, rated: 0 });
    expect(b[0]).toMatchObject({ id: 'first_party', earned: true, progress: 'Earned' });
    expect(b[1]).toMatchObject({ id: 'full_house', earned: false, progress: '8 of 10 guests' });
    expect(b.filter((x) => x.earned)).toHaveLength(1);
    expect(b.map((x) => `${x.name} ${x.how}`).join(' ')).not.toMatch(/pour|drink more|shots|finish/i);
  });
});
