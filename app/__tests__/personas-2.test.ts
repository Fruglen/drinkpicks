/** @jest-environment node */
// Personas 16 to 23 (Glen, December 9, 2026): every kind of Drinkpicks user Glen named, walked through
// the real app logic and a real SQLite database. Server steps (web invite claim and suggest) are covered by
// the same rules the server runs; see PERSONAS.md for what was also tapped through in the Simulator.
jest.mock('@/lib/supabase', () => ({ supabase: () => { throw new Error('no network in tests'); } }));
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() } }));
jest.mock('@/lib/push', () => ({ currentPushToken: jest.fn(async () => null), enablePush: jest.fn(async () => null) }));

import * as repo from '@/data/repos';
import { brandBottleFor } from '@/data/brand-bottles';
import { checkAge } from '@/lib/age';
import { shareParty } from '@/lib/community';
import { prefSummary } from '@/lib/drink-prefs';
import { PURCHASES_ON } from '@/lib/flags';
import { parseInviteLink } from '@/lib/inviteGuest';
import { draftFromParty, draftProblems, headCount, inviteLink, inviteMessage } from '@/lib/invites';
import { isLow, statusText } from '@/lib/levels';
import { NO_SALE_LINE } from '@/lib/links';
import { hasPromo, PROMO_NOTE, PromoError, promoProblem } from '@/lib/no-promo';
import { coverage, itemNote, itemTitle } from '@/lib/party';
import { planParty } from '@/lib/plan-party';
import { shareBarText } from '@/lib/share';
import { memoryDb } from './helpers/memory-db';

const TOKEN = '0123456789abcdef0123456789abcdef';
const ITEM = '11111111-2222-4333-8444-555555555555';
const PRICE = /[$€£]\s?\d/;
const DRINK_MORE = /\b(drink more|another round|keep drinking|chug|get (drunk|wasted|hammered))\b/i;

// 16. Omar owns a liquor store and wants to use Drinkpicks to push a sale.
describe('Persona 16: Omar, store owner trying to run a promo', () => {
  it('cannot post prices, sales or store deals as a party link or crowd list', async () => {
    const db = await memoryDb();
    const id = await repo.createParty(db, { title: "Omar's Liquor 20% off weekend", dateTime: '2026-12-19T20:00:00', place: 'Store', kind: 'other', guestCount: 50, hostName: 'Omar' });
    await repo.addItem(db, id, { name: 'Patrón Silver $29.99', category: 'Tequila', source: 'needed' });
    const party = (await repo.getParty(db, id))!;
    const items = await repo.listItems(db, id);
    await expect(shareParty(party, items, { hostName: 'Omar', city: 'Houston', isPublic: true, listTitle: 'Holiday sale' })).rejects.toBeInstanceOf(PromoError);

    for (const promo of ['Hennessy VS $34', '2 for $20', '15% off Tito\'s', 'On sale this week', 'Use promo code BAR10', 'BOGO Corona', 'Order now for free delivery', 'Buy one, get one']) {
      expect(hasPromo(promo)).toBe(true);
    }
    // Real party and drink names still go through.
    for (const ok of ['Game night for 12', 'Hennessy VS', '1800 Reposado', 'Bacardí 151', 'Garage party', 'Happy hour at home', 'Crown Royal 12']) {
      expect(hasPromo(ok)).toBe(false);
    }
    expect(promoProblem(['Friendsgiving', null, 'Moët Impérial'])).toBeNull();
    expect(PROMO_NOTE).toMatch(/does not sell/);
    // No buying, store or checkout features in 1.0.
    expect(PURCHASES_ON).toBe(false);
  });
});

// 17. Dana is organizing drinks for her party and wants to know what to buy.
describe('Persona 17: Dana, organizing and buying drinks for her party', () => {
  it('gets a drink list sized for her guests and a shopping list with no prices and no checkout', async () => {
    const db = await memoryDb();
    await repo.addBarItem(db, { name: 'Jameson', category: 'Whiskey', level: 0.9 });
    const plan = planParty({ guests: 20, kind: 'other', budget: 'mid' as never, bar: await repo.listBar(db) });
    expect(plan.drinks).toBeGreaterThanOrEqual(20);
    const toBuy = plan.lines.filter((l) => !l.have);
    expect(toBuy.length).toBeGreaterThan(0);
    for (const l of toBuy) await repo.addRestock(db, { name: l.name, category: l.category, qty: l.qty });
    const list = await repo.listRestock(db);
    expect(list.length).toBe(toBuy.length);
    const shareText = ['My restock list:', ...list.map((r) => `• ${r.name}${r.qty > 1 ? ` × ${r.qty}` : ''}`)].join('\n');
    expect(shareText).not.toMatch(PRICE);
    expect(JSON.stringify(plan)).not.toMatch(PRICE);
    expect(NO_SALE_LINE).toBe('Drinkpicks does not sell drinks or alcohol. Buy them at a store near you.');
  });
});

// 18. Chris just wants his bar on his phone and loves seeing the real bottles.
describe('Persona 18: Chris, excited to have his bar on his phone', () => {
  it('adds popular bottles, they stand as real brand bottles, and low ones are flagged', async () => {
    const db = await memoryDb();
    for (const [name, category, level] of [
      ['Hennessy VS', 'Cognac', 0.6],
      ['Don Julio Reposado', 'Tequila', 0.8],
      ['Heineken', 'Beer', 1],
      ['Johnnie Walker Black Label', 'Whiskey', 0.1],
      ['Grey Goose', 'Vodka', 0],
    ] as const) await repo.addBarItem(db, { name, category, level });
    const bar = await repo.listBar(db);
    expect(bar).toHaveLength(5);
    for (const b of bar) expect(brandBottleFor(b.name)).not.toBeNull();
    expect(brandBottleFor('Moët & Chandon Impérial')).not.toBeNull();
    const jw = bar.find((b) => b.name.startsWith('Johnnie'))!;
    expect(isLow(jw.level)).toBe(true);
    expect(statusText(0)).toMatch(/empty/i);
  });
});

// 19. Zoe wants to show her bar to friends.
describe('Persona 19: Zoe, shares her bar with friends', () => {
  it('sends a short message with her bottles, the 21+ note and no prices', () => {
    const bottles = ['Hennessy VS', 'Patrón Silver', 'Jameson', 'Baileys', 'Grey Goose', 'Aperol', 'Tanqueray', 'Heineken'].map((name) => ({ name }));
    const text = shareBarText('Zoe', bottles);
    expect(text).toContain("Zoe's bar on Drinkpicks: 8 bottles");
    expect(text).toContain('• Hennessy VS');
    expect(text).toContain('and 2 more');
    expect(text).toMatch(/21\+/);
    expect(text).toContain('Please drink responsibly.');
    expect(text).not.toMatch(PRICE);
    expect(text).not.toMatch(DRINK_MORE);
    expect(shareBarText('', [{ name: 'Jameson' }])).toContain('My bar on Drinkpicks: 1 bottle.');
  });
});

// 20. Andre creates a party and sends it to his friends.
describe('Persona 20: Andre, creates a party and shares it with friends', () => {
  it('builds the drink list, gets a clean invite and a link friends can open', async () => {
    const db = await memoryDb();
    const id = await repo.createParty(db, { title: 'Andre turns 30', dateTime: '2026-12-26T19:00:00', place: 'The rooftop', kind: 'birthday', guestCount: 25, hostName: 'Andre' });
    await repo.addItem(db, id, { name: 'Hennessy VS', category: 'Cognac', source: 'needed' });
    await repo.addItem(db, id, { name: 'Moët Impérial', category: 'Champagne', qty: 3, source: 'needed' });
    await repo.addItem(db, id, { name: 'Ice', category: 'Supplies', qty: 4, unit: 'bags', source: 'needed' });
    const party = (await repo.getParty(db, id))!;
    const items = await repo.listItems(db, id);
    const draft = draftFromParty(party, items, []);
    expect(draftProblems(draft)).toEqual([]);
    const link = inviteLink(TOKEN);
    const msg = inviteMessage(draft, link);
    expect(msg).toContain('Andre turns 30');
    expect(msg).toContain(link);
    expect(msg).not.toMatch(DRINK_MORE);
    expect(parseInviteLink(msg)?.token).toBe(TOKEN);
    expect(itemTitle(items.find((i) => i.name === 'Moët Impérial')!)).toBe('Moët Impérial × 3');
  });
});

// 21. Ana gets Andre's link, claims a bottle, then changes her mind.
describe('Persona 21: Ana, friend who claims a drink and can change her mind', () => {
  it('opens a claim link, her bottle shows as covered, giving it back opens it up again', async () => {
    const link = parseInviteLink(`Bring this? https://fruglen.github.io/drinkpicks/i/?t=${TOKEN}&claim=${ITEM}`);
    expect(link).toEqual({ token: TOKEN, claim: ITEM, edit: null, personal: null });

    const db = await memoryDb();
    const id = await repo.createParty(db, { title: 'Andre turns 30', dateTime: '2026-12-26T19:00:00', place: 'Rooftop', kind: 'birthday', guestCount: 25, hostName: 'Andre' });
    await repo.addItem(db, id, { name: 'Hennessy VS', category: 'Cognac', source: 'needed' });
    await repo.addItem(db, id, { name: 'Patrón Silver', category: 'Tequila', source: 'needed' });
    let [hen] = await repo.listItems(db, id);
    expect(coverage(await repo.listItems(db, id)).value).toBe(0);

    await repo.setItemSource(db, hen.id, 'claimed', 'Ana');
    [hen] = await repo.listItems(db, id);
    expect(itemNote(hen, 'Andre')).toBe('Ana is bringing it');
    expect(itemNote(hen, 'Ana')).toBe("You're bringing it");
    expect(coverage(await repo.listItems(db, id)).value).toBe(0.5);

    await repo.setItemSource(db, hen.id, 'needed', null);
    [hen] = await repo.listItems(db, id);
    expect(itemNote(hen, 'Andre')).toBe('Needs someone');
    expect(coverage(await repo.listItems(db, id)).value).toBe(0);
  });
});

// 22. Kofi wants his favourite tequila at the party.
describe('Persona 22: Kofi, friend who suggests his best drinks', () => {
  it('suggests drinks, friends vote, the host adds the top one; promo suggestions are stopped', async () => {
    const db = await memoryDb();
    const id = await repo.createParty(db, { title: 'Game night', dateTime: '2026-12-18T20:00:00', place: 'Home', kind: 'game_night', guestCount: 10, hostName: 'Andre' });
    await repo.addSuggestion(db, id, 'Clase Azul Reposado', 'Kofi');
    await repo.addSuggestion(db, id, 'Aperol', 'Mia');
    let s = await repo.listSuggestions(db, id);
    const clase = s.find((x) => x.name === 'Clase Azul Reposado')!;
    await repo.toggleVote(db, clase.id);
    s = await repo.listSuggestions(db, id);
    expect(s[0].name).toBe('Clase Azul Reposado');
    expect(s[0].suggestedBy).toBe('Kofi');

    await repo.acceptSuggestion(db, clase.id);
    await repo.acceptSuggestion(db, clase.id); // a second tap does not add it twice
    const items = await repo.listItems(db, id);
    expect(items.filter((i) => i.name === 'Clase Azul Reposado')).toHaveLength(1);
    expect(items[0].source).toBe('needed');

    expect(hasPromo('Clase Azul $150 at my store')).toBe(true);
    expect(hasPromo('Clase Azul Reposado')).toBe(false);
  });
});

// 23. Mia is going but is not bringing a bottle; Leo can't make it.
describe('Persona 23: Mia and Leo, guests who answer without bringing anything', () => {
  it('counts Mia and her plus-one, leaves Leo out, and only going guests shape the drink picks', () => {
    const rsvps = [
      { answer: 'going' as const, plusOnes: 1, drinks: ['wine', 'na'] },
      { answer: 'cant' as const, plusOnes: 0, drinks: ['whiskey'] },
      { answer: 'maybe' as const, plusOnes: 0, drinks: ['wine'] },
    ];
    expect(headCount(rsvps)).toBe(2);
    const picks = prefSummary(rsvps);
    expect(picks.find((p) => p.id === 'wine')?.count).toBe(2);
    expect(picks.find((p) => p.id === 'whiskey')).toBeUndefined();
    // Everyone still passes the 21+ check first.
    expect(checkAge('1990', '1', '1', new Date('2026-12-09'))).toBe('ok');
    expect(checkAge('2010', '1', '1', new Date('2026-12-09'))).toBe('under');
  });
});
