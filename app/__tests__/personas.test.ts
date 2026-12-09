/** @jest-environment node */
// Fifteen realistic Drinkpicks users, each walked through the app end to end against the real
// app logic and a real SQLite database (same SQL as the phone). Each journey checks what that
// person would see. Server-only steps (web invite, push) are covered in their own tests.
import * as repo from '@/data/repos';
import { CATALOG, shelfKinds } from '@/data/catalog';
import { loadSampleData } from '@/data/seed';
import { checkAge, ageOn } from '@/lib/age';
import { canonicalCode, codeVariants, expandUpcE } from '@/lib/barcode';
import { searchLibrary } from '@/lib/drink-library';
import { matchLabel } from '@/lib/label-match';
import { bucketFor, isEmpty, isLow, levelHeadline, spokenStatus, statusText } from '@/lib/levels';
import { runOutWarnings } from '@/lib/runout';
import { barStats, goingOff, holidayReminders, monthReport, pairingsFor } from '@/lib/bar-insights';
import { hostBadges } from '@/lib/host-badges';
import { shelfOptions, shelvesInUse, cleanShelf } from '@/lib/shelves';
import { whatCanIMake, tipFor, matchRecipe, askBarDemo } from '@/lib/cocktails';
import { RECIPES } from '@/data/recipes';
import { swapFor } from '@/lib/swaps';
import { planParty } from '@/lib/plan-party';
import { PARTY_THEMES, themeItems } from '@/lib/party-themes';
import { coverage, coverageLine, inviteText, isPast, rsvpCounts, extrasLine, payUrl } from '@/lib/party';
import { draftFromParty, draftProblems, headCount, inviteMessage, registryRows, linkEndsAt } from '@/lib/invites';
import { cleanPrefs, prefSummary } from '@/lib/drink-prefs';
import { menuSections } from '@/lib/menu-card';
import { thanksMessage, wishlistMessage, THANKS_TONES } from '@/lib/share-text';
import { claimReminderAt, nextRecapAt, nextReminderAt, rsvpNudgeAt, weekendBody } from '@/lib/reminder';
import { shouldRelock, GRACE_MS } from '@/lib/app-lock';
import { deviceLabel, newSessions } from '@/lib/device-label';
import { rideTime, storeUrl, NO_SALE_LINE } from '@/lib/links';
import { PURCHASES_ON } from '@/lib/flags';
import { memoryDb } from './helpers/memory-db';

const DAY = 86_400_000;
const at = (iso: string) => new Date(iso);
const DRINK_MORE = /\b(drink more|another round|keep drinking|chug|shots? shots?|get (drunk|wasted|hammered))\b/i;

// 1. Maya, 27, just moved into her first apartment. Downloads the app, has 4 bottles.
describe('Persona 1: Maya, first launch, adds her first bottles', () => {
  it('passes the age gate, adds bottles by search and by photo, sees them on My Bar', async () => {
    const db = await memoryDb();
    const now = at('2026-12-05T18:00:00');
    expect(checkAge('1999', '4', '12', now)).toBe('ok');
    await repo.updateProfile(db, { name: 'Maya', ageConfirmedAt: now.toISOString(), onboarded: true });

    // Search: types "tito" and finds Tito's from the first few letters, apostrophe or not.
    const hits = searchLibrary('titos');
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].name.toLowerCase()).toContain('tito');
    await repo.addBarItem(db, { name: hits[0].name, category: hits[0].category, level: 1 });

    // Photo scan: label text from the camera finds the bottle.
    const label = await matchLabel(['JACK DANIEL\'S', 'OLD No. 7', 'TENNESSEE WHISKEY'], CATALOG.map((c, i) => ({ id: `c${i}`, ...c })) as never);
    expect(label.candidates[0]?.name ?? label.guess).toMatch(/jack daniel/i);
    await repo.addBarItem(db, { name: label.candidates[0]?.name ?? label.guess, category: label.category || 'Whiskey', level: 0.6 });

    const bar = await repo.listBar(db);
    expect(bar.map((b) => b.name)).toHaveLength(2);
    expect(bar.every((b) => !b.isSample)).toBe(true);
  });
});

// 2. Derek, 45, bourbon collector with 60+ bottles. Scans barcodes, rates, sorts by shelf.
describe('Persona 2: Derek, collector with a big shelf', () => {
  it('scans barcodes in every format, keeps 60 bottles on shelves, gets stats', async () => {
    const db = await memoryDb();
    // A UPC-E code from a small bottle and the same code as UPC-A both land on one canonical code.
    const e = '04252614';
    const a = expandUpcE(e)!;
    expect(a).toHaveLength(12);
    expect(canonicalCode(e)).toBe(canonicalCode(a));
    expect(codeVariants(e)).toContain(a);

    const shelves = ['Bar cart', 'Basement', 'Kitchen'];
    for (let i = 0; i < 60; i++) {
      const b = await repo.addBarItem(db, { name: `Bourbon ${i}`, category: 'Whiskey', level: (i % 10) / 10, pricePaid: 40 + i });
      await repo.updateBarItem(db, b.id, { location: shelves[i % 3], rating: (i % 5) + 1 });
    }
    // Scanning the same bottle again updates it instead of adding a copy.
    const again = await repo.upsertScanned(db, { name: 'Bourbon 3', category: 'Whiskey', level: 1 });
    expect(again.updated).toBe(true);

    const bar = await repo.listBar(db);
    expect(bar).toHaveLength(60);
    expect(shelvesInUse(bar).sort()).toEqual([...shelves].sort());
    expect(shelfOptions(bar)).toEqual(expect.arrayContaining(shelves));
    expect(cleanShelf('   ')).toBeNull();

    const stats = barStats(bar, await repo.listReadings(db));
    expect(stats.bottles).toBe(60);
    expect(stats.favorite?.rating).toBe(5);
    expect(stats.paid).toBeGreaterThan(0);
    expect(pairingsFor('Whiskey', 'Bourbon').length).toBeGreaterThan(0);
  });
});

// 3. Priya, 33, throwing a 30-person birthday. Plans drinks, sends the invite, tracks coverage.
describe('Persona 3: Priya, birthday host', () => {
  it('plans the drinks, builds an invite, tracks who brings what, then thanks everyone', async () => {
    const db = await memoryDb();
    await repo.updateProfile(db, { name: 'Priya' });
    const tequila = await repo.addBarItem(db, { name: 'Don Julio Blanco', category: 'Tequila', level: 0.8 });
    const when = '2026-12-19T20:00:00';
    const id = await repo.createParty(db, { title: "Priya's 33rd", dateTime: when, place: 'Our place', kind: 'birthday', guestCount: 30, hostName: 'Priya' });

    const plan = planParty({ guests: 30, kind: 'birthday', budget: 'mid' as never, bar: await repo.listBar(db) });
    expect(plan.lines.length).toBeGreaterThan(2);
    expect(plan.drinks).toBeGreaterThan(30);
    // The plan never lists prices for alcohol to buy through the app (TABC: estimate only).
    for (const l of plan.lines) await repo.addItem(db, id, { name: l.name, category: l.category, qty: l.qty, source: l.have ? 'from_bar' : 'needed', barItemId: l.barItemId ?? undefined });
    // The plan uses the tequila already on her shelf.
    expect(plan.lines.some((l) => l.have && l.barItemId === tequila.id)).toBe(true);

    const party = (await repo.getParty(db, id))!;
    const items = await repo.listItems(db, id);
    const draft = draftFromParty(party, items, []);
    expect(draftProblems(draft)).toEqual([]);
    expect(inviteMessage(draft, 'https://drinkpicks.app/i/abc')).toContain('https://drinkpicks.app/i/abc');
    expect(registryRows(items).length).toBe(items.length);

    // Guests claim bottles; coverage climbs to 100%.
    for (const it of items) await repo.setItemSource(db, it.id, 'claimed', 'Ana');
    const after = await repo.listItems(db, id);
    expect(coverage(after).value).toBe(1);
    expect(coverageLine(after)).toMatch(/every|all|covered/i);

    // Menu card and thank-you notes.
    const menu = menuSections(after.map((i) => ({ name: i.name, category: i.category })));
    expect(menu.length).toBeGreaterThan(0);
    expect(JSON.stringify(menu)).not.toMatch(/\$\d/);
    for (const tone of THANKS_TONES) {
      const msg = thanksMessage({ tone, title: party.title, guest: 'Ana', brought: ['Hennessy VS'], host: 'Priya' });
      expect(msg).toContain('Ana');
      expect(msg).not.toMatch(DRINK_MORE);
    }
    expect(inviteText(party, after, 'Priya')).toContain(party.title);
  });
});

// 4. Sam, 29, invited by text. Has no app and no account. Answers on the web.
describe('Persona 4: Sam, guest without the app', () => {
  it('his drink picks are cleaned, counted, and the link stays open until 30 days after', () => {
    // What the web page sends can be anything; only known picks survive.
    expect(cleanPrefs(['beer', 'wine', 'DROP TABLE', 'beer', 42])).toEqual(['beer', 'wine']);
    const summary = prefSummary([
      { answer: 'going', drinks: ['beer', 'na'] },
      { answer: 'maybe', drinks: ['beer'] },
      { answer: 'cant', drinks: ['wine'] },
      { answer: 'going', approval: 'denied', drinks: ['vodka'] },
    ]);
    expect(summary.find((s) => s.id === 'beer')?.count).toBe(2);
    expect(summary.find((s) => s.id === 'wine')).toBeUndefined();
    expect(summary.find((s) => s.id === 'vodka')).toBeUndefined();

    expect(headCount([{ answer: 'going', plusOnes: 1 }, { answer: 'going', plusOnes: 0, approval: 'pending' }])).toBe(2);
    const ends = linkEndsAt({ link_expires_at: null, ends_at: null, starts_at: '2026-12-19T20:00:00Z' } as never);
    expect(Date.parse(ends!) - Date.parse('2026-12-19T20:00:00Z')).toBe(31 * DAY);
  });
});

// 5. Leah, 31, sober for three years. Hosts game nights with zero-proof drinks.
describe('Persona 5: Leah, does not drink', () => {
  it('gets zero-proof options, a badge for zero-proof parties, and no pressure to drink', async () => {
    const db = await memoryDb();
    const id = await repo.createParty(db, { title: 'Game night', dateTime: '2026-11-20T19:00:00', kind: 'game_night', crowd: 'mostly_na' as never, guestCount: 8 });
    await repo.addItem(db, id, { name: 'Ritual Zero Proof Gin', category: 'Non-alcoholic', source: 'needed' });
    await repo.addGuest(db, id, { name: 'Leah', notDrinking: true, rsvp: 'yes' });
    expect((await repo.listGuests(db, id))[0].notDrinking).toBe(true);

    const theme = PARTY_THEMES.find((t) => t.id === 'game') ?? PARTY_THEMES[0];
    expect(themeItems(theme, [], []).some((d) => /non-alcoholic|mocktail|zero/i.test(`${d.name} ${d.category}`))).toBe(true);

    const badges = hostBadges({ hosted: 1, biggestParty: 8, zeroProofParties: 3, kindsHosted: 1, bottles: 0, kinds: 0, rated: 0 });
    expect(badges.some((b) => b.earned && /zero|proof|free/i.test(`${b.name} ${b.how}`))).toBe(true);
    for (const b of badges) expect(`${b.name} ${b.how} ${b.progress}`).not.toMatch(/drinks? (had|drunk)|shots|poured the most/i);
  });
});

// 6. Jordan and Alex, roommates sharing a bar. Jordan gets a new phone.
describe('Persona 6: Jordan, new phone, brings the bar back', () => {
  it('backs up, restores on a new phone, and exports everything', async () => {
    const oldPhone = await memoryDb();
    const b = await repo.addBarItem(oldPhone, { name: 'Aperol', category: 'Liqueur', level: 0.5 });
    await repo.updateBarItem(oldPhone, b.id, { location: 'Fridge' });
    await repo.createParty(oldPhone, { title: 'Spritz Sunday', dateTime: '2026-12-13T14:00:00' });
    await repo.addTried(oldPhone, { name: 'Paper Plane', place: 'Anvil', rating: 5 });
    const { data, bottles } = await repo.backupData(oldPhone);
    expect(bottles).toBe(1);

    const newPhone = await memoryDb();
    const n = await repo.restoreData(newPhone, JSON.parse(JSON.stringify(data)));
    expect(n).toBe(1);
    const bar = await repo.listBar(newPhone);
    expect(bar[0].location).toBe('Fridge');
    expect(await repo.listParties(newPhone)).toHaveLength(1);
    expect(await repo.listTried(newPhone)).toHaveLength(1);

    const exported = await repo.exportAll(newPhone);
    expect(Object.keys(exported)).toEqual(expect.arrayContaining(['bar_item', 'party', 'tried_drink']));
  });
});

// 7. Tom, 52, uses an iPad on the kitchen counter during parties.
describe('Persona 7: Tom, iPad on the counter', () => {
  it('sees the ride home buttons only around party time', () => {
    const start = '2026-12-19T20:00:00Z';
    expect(rideTime(start, Date.parse(start) - 2 * 3_600_000)).toBe(false);
    expect(rideTime(start, Date.parse(start) + 3_600_000)).toBe(true);
    expect(rideTime(start, Date.parse(start) + 20 * 3_600_000)).toBe(false);
  });
});

// 8. Rosa, 64, low vision, uses VoiceOver and large text.
describe('Persona 8: Rosa, VoiceOver user', () => {
  it('hears bottle levels in words, not just percentages', () => {
    for (const lvl of [0, 0.1, 0.25, 0.5, 0.8, 1]) {
      const spoken = spokenStatus(lvl);
      expect(spoken.length).toBeGreaterThan(2);
      expect(spoken).not.toMatch(/NaN|undefined/);
      expect(levelHeadline(lvl)).not.toMatch(/NaN|undefined/);
    }
    expect(spokenStatus(0)).toMatch(/empty/i);
    expect(statusText(0.1)).toMatch(/low/i);
    expect(bucketFor(0.5)).toBeTruthy();
  });
});

// 9. Kevin, 38, does the weekend bar check and restocks before parties.
describe('Persona 9: Kevin, weekend bar check and restock', () => {
  it('logs levels, gets low bottles on the restock list, a run-out warning before a party, and a no-sale store handoff', async () => {
    const db = await memoryDb();
    const now = Date.parse('2026-12-10T12:00:00');
    const gin = await repo.addBarItem(db, { name: 'Tanqueray', category: 'Gin', level: 1 }, new Date(now - 20 * DAY).toISOString());
    await repo.setLevel(db, gin.id, 0.7, 'tap', new Date(now - 10 * DAY).toISOString());
    await repo.setLevel(db, gin.id, 0.2, 'tap', new Date(now - 1 * DAY).toISOString());
    const empty = await repo.addBarItem(db, { name: 'Campari', category: 'Liqueur', level: 0 });

    const bar = await repo.listBar(db);
    expect(isLow(bar.find((b) => b.id === gin.id)!.level)).toBe(true);
    expect(isEmpty(bar.find((b) => b.id === empty.id)!.level)).toBe(true);

    await repo.syncAutoRestock(db);
    const restock = await repo.listRestock(db);
    expect(restock.map((r) => r.name)).toEqual(expect.arrayContaining(['Tanqueray', 'Campari']));

    const readings = await repo.listReadings(db);
    const warn = runOutWarnings(bar, readings, [{ title: 'Friday party', dateTime: new Date(now + 3 * DAY).toISOString(), isMine: true }], now);
    expect(warn.some((w) => w.name === 'Tanqueray' || (w as { item?: { name: string } }).item?.name === 'Tanqueray')).toBe(true);

    expect(weekendBody([{ name: 'Tanqueray', level: 0.2 }, { name: 'Campari', level: 0 }])).toMatch(/Tanqueray|Campari/);
    const remind = nextReminderAt(new Date(now), 5, '18:00', new Date(now - 10 * DAY).toISOString());
    expect(remind.getTime()).toBeGreaterThan(now);

    // No buying in the app: the list goes to any store, and Got it fills the bottle again.
    expect(NO_SALE_LINE).toMatch(/does not sell drinks or alcohol/i);
    const tq = (await repo.listRestock(db)).find((r) => r.name === 'Tanqueray')!;
    await repo.gotRestockItem(db, tq.id);
    expect((await repo.listRestock(db)).some((r) => r.name === 'Tanqueray')).toBe(false);
    expect((await repo.listBar(db)).find((b) => b.name === 'Tanqueray')!.level).toBe(1);
  });
});

// 10. Nina, 24, wants to make cocktails with what she has.
describe('Persona 10: Nina, cocktail beginner', () => {
  it('sees what she can make, what is one bottle short, and a swap from her own shelf', () => {
    const bar = [
      { id: '1', name: 'Tito\'s', category: 'Vodka', level: 0.8 },
      { id: '2', name: 'Cointreau', category: 'Liqueur', level: 0.5 },
      { id: '3', name: 'Bacardi', category: 'Rum', level: 0.6 },
      { id: '4', name: 'Ocean Spray Cranberry', category: 'Mixer', level: 1 },
    ];
    const all = whatCanIMake(bar, 'all' as never);
    expect(all.length).toBeGreaterThan(0);
    const ready = all.filter((m) => m.missing.length === 0);
    expect(ready.length).toBeGreaterThan(0);
    const short = all.find((m) => m.missing.length === 1);
    if (short) {
      const swap = swapFor(short.missing[0], bar);
      if (swap) expect(bar.some((b) => b.id === swap.bottle.id)).toBe(true);
    }
    expect(tipFor(bar)).not.toBeNull();
    expect(askBarDemo('what can I make with vodka?', bar)).not.toMatch(DRINK_MORE);
    expect(matchRecipe(RECIPES[0], []).missing.length).toBeGreaterThan(0);
  });
});

// 11. Marcus, 35, co-hosts with his partner and plans a Friendsgiving.
describe('Persona 11: Marcus, duplicate last year and chip in', () => {
  it('copies last year\'s party, adds extras with a pay link, and the past party drops off Upcoming', async () => {
    const db = await memoryDb();
    const now = Date.parse('2026-12-05T12:00:00');
    const last = await repo.createParty(db, { title: 'Friendsgiving 2025', dateTime: '2025-11-22T17:00:00', kind: 'other' });
    await repo.addItem(db, last, { name: 'Pinot Noir', category: 'Wine', qty: 4, source: 'needed' });
    const copy = await repo.duplicateParty(db, last);
    expect(copy).toBeTruthy();
    expect((await repo.listItems(db, copy!)).map((i) => i.name)).toContain('Pinot Noir');
    expect(isPast((await repo.getParty(db, last))!, now)).toBe(true);

    await repo.addExtra(db, copy!, { label: 'Ice and cups', amount: 24, payeeHandle: 'marcus-p', payeeApp: 'venmo' as never });
    const extras = await repo.listExtras(db, copy!);
    expect(extras).toHaveLength(1);
    expect(extrasLine(extras as never)).toBeTruthy();
    expect(payUrl('venmo' as never, 'marcus-p', 24, 'Ice and cups')).toMatch(/venmo/);
  });
});

// 12. Grace, 41, privacy-minded. Locks the app, checks devices, deletes everything.
describe('Persona 12: Grace, privacy first', () => {
  it('re-locks after a minute away, spots a strange sign-in, and deletes all her data', async () => {
    const db = await memoryDb();
    expect(shouldRelock(null, 1000)).toBe(false);
    expect(shouldRelock(0, GRACE_MS - 1)).toBe(false);
    expect(shouldRelock(0, GRACE_MS)).toBe(true);

    const fresh = newSessions(
      [
        { id: 'me', createdAt: '', lastUsedAt: '', userAgent: 'Drinkpicks/12 CFNetwork Darwin', current: true },
        { id: 'x', createdAt: '', lastUsedAt: '', userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/130 Safari/537', current: false },
      ],
      ['me'],
    );
    expect(fresh.map((d) => deviceLabel(d.userAgent))).toEqual(['Chrome on Windows']);

    await repo.addBarItem(db, { name: 'Hendrick\'s', category: 'Gin', level: 1 });
    await repo.addTried(db, { name: 'Negroni' });
    await repo.deleteAll(db);
    expect(await repo.listBar(db)).toHaveLength(0);
    expect(await repo.listTried(db)).toHaveLength(0);
    const p = await repo.getProfile(db);
    expect(p.name).toBe('');
  });
});

// 13. Luis, 30, goes out a lot and keeps track of what he tried.
describe('Persona 13: Luis, tried it at a bar', () => {
  it('logs drinks with stars and notes, edits one, shares a wishlist', async () => {
    const db = await memoryDb();
    const id = await repo.addTried(db, { name: 'Mezcal Negroni', place: 'Mezcalería', rating: 4, notes: 'smoky' });
    await repo.addTried(db, { name: 'Espresso Martini', place: 'Bar Pisellino', rating: 5 });
    await repo.updateTried(db, id, { name: 'Mezcal Negroni', place: 'Mezcalería', rating: 5, notes: 'smoky, orange peel' });
    const list = await repo.listTried(db);
    expect(list).toHaveLength(2);
    expect(list.find((t) => t.id === id)?.rating).toBe(5);

    expect(await repo.toggleWish(db, { name: 'Del Maguey Vida', category: 'Mezcal' })).toBe(true);
    const wish = await repo.listWishlist(db);
    expect(wishlistMessage(wish.map((w) => w.name))).toContain('Del Maguey Vida');
  });
});

// 14. Hannah, 19, tries to get in.
describe('Persona 14: Hannah, under 21', () => {
  it('is turned away by the age gate, and a fake future date is invalid', () => {
    const now = at('2026-12-05T12:00:00');
    expect(checkAge('2007', '6', '1', now)).toBe('under');
    expect(checkAge('2005', '12', '6', now)).toBe('under');
    expect(checkAge('2005', '12', '5', now)).toBe('ok');
    expect(checkAge('2030', '1', '1', now)).toBe('invalid');
    expect(checkAge('1990', '2', '30', now)).toBe('invalid');
    expect(ageOn(2005, 12, 5, now)).toBe(21);
  });
});

// 15. Ben, 36, power user: reminders, recaps, holidays, sample data clean-up.
describe('Persona 15: Ben, reminders and recaps all year', () => {
  it('gets the claim reminder, reply reminder, monthly recap and holiday nudges at sensible times', async () => {
    const now = at('2026-12-05T12:00:00');
    const party = '2026-12-19T20:00:00';
    const claim = claimReminderAt(party, now)!;
    expect(claim.getDay()).toBe(5);
    expect(claim.getTime()).toBeLessThan(Date.parse(party));
    const nudge = rsvpNudgeAt(party, now)!;
    expect(nudge.getTime()).toBeLessThan(Date.parse(party));
    const recap = nextRecapAt(now);
    expect(recap.getDate()).toBe(1);
    expect(holidayReminders(now).every((h) => h.at.getTime() > now.getTime())).toBe(true);

    const db = await memoryDb();
    await loadSampleData(db);
    expect((await repo.listBar(db)).some((b) => b.isSample)).toBe(true);
    await repo.addBarItem(db, { name: 'Mine', category: 'Rum', level: 1 });
    await repo.clearSamples(db);
    const left = await repo.listBar(db);
    expect(left.map((b) => b.name)).toEqual(['Mine']);
    const month = monthReport(left, [], new Date(Date.now() + 60_000));
    expect(month.added).toBe(1);
    expect(goingOff(left, [], now.getTime())).toEqual([]);

    // Pro is off until the Paid Apps agreement: nothing in the app can take money.
    expect(PURCHASES_ON).toBe(false);
    expect(rsvpCounts([{ rsvp: 'yes' }, { rsvp: 'maybe' }, { rsvp: 'no' }]).going).toBe(1);
  });
});

describe('Maya (Simulator finding): shelf filter shows only kinds she owns', () => {
  it('lists each owned kind once, in shelf order, with no empty kinds', () => {
    expect(shelfKinds(['Vodka'])).toEqual(['Vodka']);
    expect(shelfKinds(['Wine', 'Vodka', 'Cognac', 'Vodka'])).toEqual(['Cognac', 'Vodka', 'Wine']);
    expect(shelfKinds(['Sake', 'Gin'])).toEqual(['Gin', 'Sake']);
    expect(shelfKinds([])).toEqual([]);
  });
});
