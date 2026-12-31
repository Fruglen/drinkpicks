/** @jest-environment node */
import * as repo from '@/data/repos';
import { loadSampleData } from '@/data/seed';
import { LATEST_VERSION, migrate } from '@/data/migrations';
import { CATALOG } from '@/data/catalog';
import { memoryDb } from './helpers/memory-db';

describe('migrations', () => {
  it('runs once and is idempotent', async () => {
    const db = await memoryDb();
    expect(await migrate(db)).toBe(LATEST_VERSION);
    expect(await migrate(db)).toBe(LATEST_VERSION);
  });
});

describe('profile', () => {
  it('defaults to private, Thursday 6 PM, sound on', async () => {
    const db = await memoryDb();
    const p = await repo.getProfile(db);
    expect(p.visibility).toBe('private');
    expect(p.weekendCheckDay).toBe(5);
    expect(p.weekendCheckTime).toBe('18:00');
    expect(p.soundOn).toBe(true);
    expect(p.ageConfirmedAt).toBeNull();
  });
  it('updates fields', async () => {
    const db = await memoryDb();
    const p = await repo.updateProfile(db, { name: 'Glen', ageConfirmedAt: '2026-12-04T00:00:00Z', soundOn: false });
    expect(p.name).toBe('Glen');
    expect(p.soundOn).toBe(false);
    expect(p.ageConfirmedAt).toBe('2026-12-04T00:00:00Z');
  });
});

describe('bar', () => {
  it('adds a bottle with a first level reading', async () => {
    const db = await memoryDb();
    const item = await repo.addBarItem(db, { name: '  Jameson ', category: 'Whiskey', level: 0.9 });
    expect(item.name).toBe('Jameson');
    expect(item.status).toBe('full');
    const r = await repo.listReadings(db, item.id);
    expect(r).toHaveLength(1);
    expect(r[0].level).toBe(0.9);
  });
  it('setLevel writes history and status', async () => {
    const db = await memoryDb();
    const item = await repo.addBarItem(db, { name: 'Grey Goose', category: 'Vodka' });
    await repo.setLevel(db, item.id, 0.1);
    const after = await repo.getBarItem(db, item.id);
    expect(after?.status).toBe('low');
    expect(await repo.listReadings(db, item.id)).toHaveLength(2);
  });
  it('soft deletes', async () => {
    const db = await memoryDb();
    const item = await repo.addBarItem(db, { name: 'Baileys', category: 'Liqueur' });
    await repo.deleteBarItem(db, item.id);
    expect(await repo.listBar(db)).toHaveLength(0);
  });
  it('scan upsert updates instead of duplicating (accent and case blind)', async () => {
    const db = await memoryDb();
    await repo.addBarItem(db, { name: 'Rémy Martin 1738', category: 'Cognac', level: 0.5 });
    const res = await repo.upsertScanned(db, { name: 'remy martin 1738', category: 'Cognac', level: 0.2 });
    expect(res.updated).toBe(true);
    const bar = await repo.listBar(db);
    expect(bar).toHaveLength(1);
    expect(bar[0].level).toBe(0.2);
  });
});

describe('restock and hand-offs', () => {
  it('auto-adds low and empty bottles, and removes them when refilled', async () => {
    const db = await memoryDb();
    const a = await repo.addBarItem(db, { name: 'A', category: 'Vodka', level: 0 });
    await repo.addBarItem(db, { name: 'B', category: 'Vodka', level: 0.8 });
    await repo.syncAutoRestock(db);
    let list = await repo.listRestock(db);
    expect(list.map((x) => x.name)).toEqual(['A']);
    await repo.setLevel(db, a.id, 1);
    await repo.syncAutoRestock(db);
    list = await repo.listRestock(db);
    expect(list).toHaveLength(0);
  });
  it('dismissed auto items stay dismissed', async () => {
    const db = await memoryDb();
    await repo.addBarItem(db, { name: 'A', category: 'Vodka', level: 0.1 });
    await repo.syncAutoRestock(db);
    const [row] = await repo.listRestock(db);
    await repo.removeRestock(db, row.id);
    await repo.syncAutoRestock(db);
    expect(await repo.listRestock(db)).toHaveLength(0);
  });
  it('clamps quantity to 1..24', async () => {
    const db = await memoryDb();
    await repo.addRestock(db, { name: 'Limes' });
    const [row] = await repo.listRestock(db);
    await repo.setRestockQty(db, row.id, 0);
    expect((await repo.listRestock(db))[0].qty).toBe(1);
    await repo.setRestockQty(db, row.id, 99);
    expect((await repo.listRestock(db))[0].qty).toBe(24);
  });
  it('"I got it" sets bottles to Full, adds new ones, clears the list', async () => {
    const db = await memoryDb();
    const a = await repo.addBarItem(db, { name: 'Grey Goose', category: 'Vodka', level: 0 });
    await repo.syncAutoRestock(db);
    await repo.addRestock(db, { name: 'Aperol', category: 'Liqueur' });
    const id = await repo.logHandoff(db, 'instacart', [
      { name: 'Grey Goose', qty: 1, barItemId: a.id },
      { name: 'Aperol', qty: 1, barItemId: null },
    ]);
    expect(await repo.markReceived(db, id)).toBe(2);
    const bar = await repo.listBar(db);
    expect(bar.find((x) => x.name === 'Grey Goose')?.level).toBe(1);
    expect(bar.find((x) => x.name === 'Aperol')?.category).toBe('Liqueur');
    expect(await repo.listRestock(db)).toHaveLength(0);
    expect((await repo.listHandoffs(db))[0].receivedAt).not.toBeNull();
    expect(await repo.markReceived(db, id)).toBe(0);
  });
});

describe('parties', () => {
  it('claims, gifts and suggestions never involve money', async () => {
    const db = await memoryDb();
    const p = await repo.createParty(db, { title: 'Test', dateTime: new Date().toISOString() });
    const it = await repo.addItem(db, p, { name: 'Moët Impérial', qty: 2 });
    await repo.setItemSource(db, it, 'claimed', 'Me');
    expect((await repo.getItem(db, it))?.claimedBy).toBe('Me');
    await repo.addSuggestion(db, p, 'Aperol', 'Mike', 2);
    const [s] = await repo.listSuggestions(db, p);
    await repo.toggleVote(db, s.id);
    expect((await repo.listSuggestions(db, p))[0].votes).toBe(3);
    await repo.toggleVote(db, s.id);
    expect((await repo.listSuggestions(db, p))[0].votes).toBe(2);
    await repo.acceptSuggestion(db, s.id);
    await repo.acceptSuggestion(db, s.id);
    expect((await repo.listItems(db, p)).map((x) => x.name)).toEqual(['Moët Impérial', 'Aperol']);
  });
  it('extras track who said they paid; host confirms', async () => {
    const db = await memoryDb();
    const p = await repo.createParty(db, { title: 'Test', dateTime: new Date().toISOString() });
    await repo.addExtra(db, p, { label: 'Ice', amount: 12.345, payeeHandle: '@glen', payeeApp: 'venmo' });
    const [e] = await repo.listExtras(db, p);
    expect(e.amount).toBe(12.35);
    expect(e.payeeHandle).toBe('glen');
    await repo.markExtraPaid(db, e.id, 'Ada');
    await repo.markExtraPaid(db, e.id, 'Ada', true);
    expect((await repo.listExtras(db, p))[0].paidBy).toEqual([{ name: 'Ada', confirmed: true }]);
  });
  it('copies a past list without duplicates', async () => {
    const db = await memoryDb();
    const a = await repo.createParty(db, { title: 'A', dateTime: '2026-01-01' });
    const bId = await repo.createParty(db, { title: 'B', dateTime: '2026-02-01' });
    await repo.addItem(db, a, { name: 'Jameson', qty: 2 });
    await repo.addItem(db, bId, { name: 'jameson' });
    await repo.addItem(db, a, { name: 'Ice', qty: 4 });
    await repo.copyItems(db, a, bId);
    expect((await repo.listItems(db, bId)).map((x) => x.name)).toEqual(['jameson', 'Ice']);
  });
});

describe('wishlist, catalog, export', () => {
  it('toggles wishlist', async () => {
    const db = await memoryDb();
    expect(await repo.toggleWish(db, { name: 'Macallan 12' })).toBe(true);
    expect(await repo.listWishlist(db)).toHaveLength(1);
    expect(await repo.toggleWish(db, { name: 'Macallan 12' })).toBe(false);
  });
  it('searches the catalog accent-blind', async () => {
    const db = await memoryDb();
    await repo.seedCatalog(db, CATALOG);
    const res = await repo.searchCatalog(db, 'remy');
    expect(res.map((r) => r.name)).toContain('Rémy Martin 1738');
  });
  it('sample data loads, is Texas-safe, and clears', async () => {
    const db = await memoryDb();
    await loadSampleData(db);
    expect(await repo.listBar(db)).toHaveLength(8);
    const parties = await repo.listParties(db);
    expect(parties.length).toBe(4);
    const game = parties.find((p) => p.title === 'Game Night')!;
    const items = await repo.listItems(db, game.id);
    expect(items.filter((x) => x.source === 'needed').map((x) => x.name)).toEqual(['Rémy Martin 1738', 'Moët Impérial']);
    // Loading twice does not duplicate
    await loadSampleData(db);
    expect(await repo.listBar(db)).toHaveLength(8);
    await repo.clearSamples(db);
    expect(await repo.listBar(db)).toHaveLength(0);
    expect(await repo.listParties(db)).toHaveLength(0);
  });
  it('exports and deletes everything', async () => {
    const db = await memoryDb();
    await loadSampleData(db);
    const out = await repo.exportAll(db);
    expect((out.bar_item as unknown[]).length).toBe(8);
    await repo.deleteAll(db);
    expect(await repo.listBar(db)).toHaveLength(0);
  });
});

describe('party types, crowd and hiding (v2)', () => {
  test('a party keeps its type, crowd and liked drinks', async () => {
    const db = await memoryDb();
    const id = await repo.createParty(db, { title: 'Ada turns 30', dateTime: '2026-12-12T02:00:00Z', kind: 'other', kindLabel: 'Housewarming', crowd: 'caribbean', likes: ['Red Stripe'] });
    const p = (await repo.getParty(db, id))!;
    expect(p).toMatchObject({ kind: 'other', kindLabel: 'Housewarming', crowd: 'caribbean', likes: ['Red Stripe'], shareToken: null });
    await repo.updateParty(db, id, { crowd: null, likes: [], shareToken: 'abc' });
    expect(await repo.getParty(db, id)).toMatchObject({ crowd: null, likes: [], shareToken: 'abc' });
    const plain = await repo.createParty(db, { title: 'B', dateTime: '2026-12-12T02:00:00Z', kind: 'birthday', kindLabel: 'ignored' });
    expect(await repo.getParty(db, plain)).toMatchObject({ kind: 'birthday', kindLabel: null, crowd: null, likes: [] });
  });

  test('recap ratings and hide or block', async () => {
    const db = await memoryDb();
    const pid = await repo.createParty(db, { title: 'A', dateTime: '2026-01-01' });
    await repo.addItem(db, pid, { name: 'Hennessy' });
    const [it] = await repo.listItems(db, pid);
    await repo.setItemRating(db, it.id, 4);
    expect((await repo.listItems(db, pid))[0].rating).toBe(4);
    await repo.hide(db, 'friend', 'f1', 'Mike');
    await repo.hide(db, 'friend', 'f1', null, true);
    const hidden = await repo.listHidden(db);
    expect(hidden).toHaveLength(1);
    expect(hidden[0]).toMatchObject({ kind: 'friend', target: 'f1', label: 'Mike', blocked: true });
    await repo.unhide(db, hidden[0].id);
    expect(await repo.listHidden(db)).toHaveLength(0);
  });
});

describe('shelves and tried drinks', () => {
  test('a bottle remembers where it lives; tried drinks save, edit, list and delete', async () => {
    const db = await memoryDb();
    await migrate(db);
    const b = await repo.addBarItem(db, { name: 'Hennessy VS', category: 'Cognac' });
    expect(b.location).toBeNull();
    await repo.updateBarItem(db, b.id, { location: 'Bar cart' });
    expect((await repo.getBarItem(db, b.id))?.location).toBe('Bar cart');

    const id = await repo.addTried(db, { name: '  Paper Plane ', place: 'Anvil', rating: 5, triedAt: '2026-12-01T20:00:00.000Z' });
    await repo.addTried(db, { name: 'Mezcal Negroni', triedAt: '2026-12-03T20:00:00.000Z' });
    let list = await repo.listTried(db);
    expect(list.map((t) => t.name)).toEqual(['Mezcal Negroni', 'Paper Plane']);
    await repo.updateTried(db, id, { name: 'Paper Plane', place: 'Anvil Bar', rating: 4, notes: 'Bourbon, Aperol, amaro' });
    list = await repo.listTried(db);
    expect(list[1]).toMatchObject({ place: 'Anvil Bar', rating: 4, notes: 'Bourbon, Aperol, amaro' });
    await repo.deleteTried(db, id);
    expect(await repo.listTried(db)).toHaveLength(1);
    expect((await repo.exportAll(db)).tried_drink).toHaveLength(1);
  });
});

describe('beer by the pack', () => {
  it('adds a new pack to what is left', async () => {
    const db = await memoryDb();
    await migrate(db);
    await db.run("INSERT INTO bar_item (id, name, category, pack_size, level, status, added_at, updated_at) VALUES ('beer', 'Star Lager', 'Beer', 12, ?, 'low', '2026-12-31', '2026-12-31')", [4 / 12]);
    await repo.addToPack(db, 'beer', 12);
    const [b] = await repo.listBar(db);
    expect(b).toMatchObject({ packSize: 16, level: 1 });
  });
});
