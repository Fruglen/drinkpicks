/** @jest-environment node */
// Shared household bar: two phones, one fake server.
import * as repo from '@/data/repos';
import type { Db } from '@/data/db';
import { fromShared, joinErrorText, localChanges, normalizeCode, prettyCode, syncHousehold, toShared } from '@/lib/household';
import { memoryDb } from './helpers/memory-db';

type Item = { household_id: string; item_id: string; data: unknown; deleted: boolean; updated_by: string; updated_at: string };
const server = { items: [] as Item[], members: [] as { household_id: string; user_id: string }[], clock: 0 };
let mockUser = 'u-a';

// Just enough of the Supabase client for syncHousehold.
function mockTable(name: string) {
  const filters: [string, string, unknown][] = [];
  let limit = 1000;
  const q = {
    select: () => q,
    eq: (c: string, v: unknown) => (filters.push(['eq', c, v]), q),
    gt: (c: string, v: unknown) => (filters.push(['gt', c, v]), q),
    order: () => q,
    limit: (n: number) => ((limit = n), q),
    rows(): Record<string, unknown>[] {
      const src = (name === 'household_items' ? server.items : server.members) as unknown as Record<string, unknown>[];
      return src
        .filter((r) => filters.every(([op, c, v]) => (op === 'eq' ? r[c] === v : String(r[c]) > String(v))))
        .sort((a, b) => String(a.updated_at ?? '').localeCompare(String(b.updated_at ?? '')))
        .slice(0, limit);
    },
    maybeSingle: async () => ({ data: q.rows()[0] ?? null, error: null }),
    then: (res: (v: { data: unknown; error: null }) => void) => res({ data: q.rows(), error: null }),
    upsert: async (rows: Omit<Item, 'updated_at'>[]) => {
      for (const r of rows) {
        const at = `2026-12-06T00:00:${String(++server.clock).padStart(4, '0')}Z`;
        const i = server.items.findIndex((x) => x.household_id === r.household_id && x.item_id === r.item_id);
        const row = { ...r, updated_at: at };
        if (i >= 0) server.items[i] = row;
        else server.items.push(row);
      }
      return { error: null };
    },
  };
  return q;
}

jest.mock('@/lib/supabase', () => ({
  supabase: () => ({
    auth: { getSession: async () => ({ data: { session: { user: { id: mockUser } } } }) },
    from: (n: string) => mockTable(n),
  }),
}));

async function phone(user: string): Promise<Db> {
  const db = await memoryDb();
  await repo.kvSet(db, 'household_id', 'h1');
  server.members.push({ household_id: 'h1', user_id: user });
  return db;
}
async function sync(db: Db, user: string) {
  mockUser = user;
  return syncHousehold(db);
}
const tick = (n: number) => `2026-12-06T10:00:${String(n).padStart(2, '0')}.000Z`;

beforeEach(() => {
  server.items = [];
  server.members = [];
  server.clock = 0;
});

describe('shared household bar', () => {
  it('shares a new bottle, a level change and a delete between two phones', async () => {
    const a = await phone('u-a');
    const b = await phone('u-b');
    const tito = await repo.addBarItem(a, { name: "Tito's Handmade Vodka", category: 'Vodka', sizeMl: 750, pricePaid: 24.99 }, tick(1));
    expect(await sync(a, 'u-a')).toEqual({ pulled: 0, pushed: 1 });

    expect((await sync(b, 'u-b'))?.pulled).toBe(1);
    const onB = await repo.getBarItem(b, tito.id);
    expect(onB?.name).toBe("Tito's Handmade Vodka");
    expect(onB?.pricePaid).toBeNull(); // prices stay on the phone that paid

    await repo.setLevel(b, tito.id, 0.3, 'tap', tick(5));
    await sync(b, 'u-b');
    await sync(a, 'u-a');
    expect((await repo.getBarItem(a, tito.id))?.level).toBeCloseTo(0.3);
    expect((await repo.getBarItem(a, tito.id))?.pricePaid).toBe(24.99);

    await repo.deleteBarItem(a, tito.id);
    await sync(a, 'u-a');
    await sync(b, 'u-b');
    expect(await repo.getBarItem(b, tito.id)).toBeNull();
  });

  it('does not send the same bottle again when nothing changed', async () => {
    const a = await phone('u-a');
    await repo.addBarItem(a, { name: 'Topo Chico', category: 'Mixer' }, tick(1));
    await sync(a, 'u-a');
    expect((await sync(a, 'u-a'))?.pushed).toBe(0);
    expect(await localChanges(a)).toEqual([]);
  });

  it('never shares sample bottles', async () => {
    const a = await phone('u-a');
    await repo.addBarItem(a, { name: 'Sample Gin', category: 'Gin', isSample: true }, tick(1));
    expect((await sync(a, 'u-a'))?.pushed).toBe(0);
  });

  it('keeps the later edit when both phones change the same bottle', async () => {
    const a = await phone('u-a');
    const b = await phone('u-b');
    const it = await repo.addBarItem(a, { name: 'Bulleit Bourbon', category: 'Whiskey' }, tick(1));
    await sync(a, 'u-a');
    await sync(b, 'u-b');
    await repo.setLevel(a, it.id, 0.8, 'tap', tick(10));
    await repo.setLevel(b, it.id, 0.2, 'tap', tick(20)); // later
    await sync(a, 'u-a');
    await sync(b, 'u-b');
    await sync(a, 'u-a');
    expect((await repo.getBarItem(a, it.id))?.level).toBeCloseTo(0.2);
    expect((await repo.getBarItem(b, it.id))?.level).toBeCloseTo(0.2);
  });

  it('stops quietly when this person was removed, and keeps the bottles', async () => {
    const a = await phone('u-a');
    await repo.addBarItem(a, { name: 'Lone Star', category: 'Beer' }, tick(1));
    server.members = [];
    expect(await sync(a, 'u-a')).toBeNull();
    expect(await repo.kvGet(a, 'household_id')).toBeNull();
    expect((await repo.listBar(a)).length).toBe(1);
  });
});

describe('shared bottle data', () => {
  it('keeps local photo files and prices off the server', () => {
    const d = toShared({
      id: 'x1234567', catalog_id: null, name: 'Aperol', category: 'Liqueur', size_ml: 750, pack_size: null, level: 0.5, rating: null, notes: null,
      location: 'Kitchen', bought_at_store: 'H-E-B', image_uri: 'file:///var/mobile/photo.jpg', is_sample: 0, added_at: tick(1), updated_at: tick(2), deleted_at: null,
    });
    expect(d.imageUrl).toBeNull();
    expect(JSON.stringify(d)).not.toMatch(/price/i);
  });

  it('ignores malformed rows', () => {
    expect(fromShared(null)).toBeNull();
    expect(fromShared({ name: '' })).toBeNull();
    expect(fromShared({ name: 'Gin', level: 7, imageUrl: 'http://x' })).toMatchObject({ name: 'Gin', level: 1, imageUrl: null, category: 'Other' });
  });

  it('reads codes the way people type them', () => {
    expect(normalizeCode('abcde-23456')).toBe('ABCDE23456');
    expect(prettyCode('ABCDE23456')).toBe('ABCDE-23456');
    expect(joinErrorText('That code did not work')).toMatch(/did not work/);
  });
});
