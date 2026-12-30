/** @jest-environment node */
import * as repo from '@/data/repos';
import type { WishlistItem } from '@/data/types';
import { huntTip, isAllocated, splitHunt } from '@/lib/hunt';
import { memoryDb } from './helpers/memory-db';

const w = (p: Partial<WishlistItem> & { id: string; name: string }): WishlistItem => ({ category: null, imageUri: null, fromFriendId: null, createdAt: '2026-12-01T00:00:00Z', hunting: false, huntNote: null, ...p });

describe('hunt list', () => {
  it('knows the bottles stores sell by lottery', () => {
    expect(isAllocated("Blanton's Single Barrel")).toBe(true);
    expect(isAllocated('Pappy Van Winkle 15')).toBe(true);
    expect(isAllocated('W.L. Weller Special Reserve')).toBe(true);
    expect(isAllocated("Booker's Reserve")).toBe(true);
    expect(isAllocated("Booker's")).toBe(false);
    expect(isAllocated("Tito's")).toBe(false);
    expect(huntTip('Weller 12')).toMatch(/lottery/);
    expect(huntTip("Tito's")).not.toMatch(/\$|price|deal/i);
  });

  it('puts hunted bottles first, oldest first', () => {
    const s = splitHunt([
      w({ id: 'a', name: 'A', hunting: true, createdAt: '2026-12-10T00:00:00Z' }),
      w({ id: 'b', name: 'B' }),
      w({ id: 'c', name: 'C', hunting: true, createdAt: '2026-11-01T00:00:00Z' }),
    ]);
    expect(s.hunting.map((x) => x.id)).toEqual(['c', 'a']);
    expect(s.wishes.map((x) => x.id)).toEqual(['b']);
  });

  it('saves hunts and notes on the phone', async () => {
    const db = await memoryDb();
    const id = await repo.addHunt(db, '  Weller 12  ', 'Whiskey');
    let list = await repo.listWishlist(db);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ name: 'Weller 12', hunting: true, huntNote: null });
    await repo.setHunt(db, id, true, 'Asked at the store on Main St. Lottery in March.');
    list = await repo.listWishlist(db);
    expect(list[0].huntNote).toBe('Asked at the store on Main St. Lottery in March.');
    expect(await repo.addHunt(db, 'Weller 12')).toBe(id);
    await repo.setHunt(db, id, false);
    expect((await repo.listWishlist(db))[0]).toMatchObject({ hunting: false, huntNote: 'Asked at the store on Main St. Lottery in March.' });
  });
});
