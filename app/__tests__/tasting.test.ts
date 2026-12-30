/** @jest-environment node */
import * as repo from '@/data/repos';
import type { PartyGuest, PartyItem, TastingScore } from '@/data/types';
import { ME, pourLabel, scoreFor, tasters, tastingResults } from '@/lib/tasting';
import { memoryDb } from './helpers/memory-db';

const guest = (name: string, rsvp: PartyGuest['rsvp'], notDrinking = false): PartyGuest => ({ id: name, partyId: 'p', name, initials: null, color: null, rsvp, notDrinking });
const item = (id: string, name: string): PartyItem => ({ id, partyId: 'p', name, category: 'Whiskey', imageKey: null, qty: 1, unit: null, source: 'from_bar', claimedBy: null, barItemId: null, wentFast: false, rating: null, sort: 0 });
const score = (itemId: string, taster: string, n: number): TastingScore => ({ id: `${itemId}${taster}`, partyId: 'p', itemId, taster, score: n, note: null, updatedAt: '' });

describe('tasting night', () => {
  it('lets the host and guests who are coming and drinking score', () => {
    expect(tasters([guest('Ana', 'yes'), guest('Ben', 'no'), guest('Cam', 'maybe'), guest('Dee', 'yes', true), guest('Ana', 'yes')])).toEqual([ME, 'Ana', 'Cam']);
  });

  it('ranks drinks by average, hides names in a blind tasting', () => {
    const items = [item('a', 'Buffalo Trace'), item('b', "Maker's Mark"), item('c', 'Eagle Rare')];
    const scores = [score('a', ME, 3), score('a', 'Ana', 4), score('b', ME, 5), score('b', 'Ana', 4)];
    const r = tastingResults(items, scores);
    expect(r.map((x) => [x.label, x.average, x.count])).toEqual([["Maker's Mark", 4.5, 2], ['Buffalo Trace', 3.5, 2], ['Eagle Rare', 0, 0]]);
    expect(tastingResults(items, scores, true)[0].label).toBe(pourLabel(1));
    expect(scoreFor(scores, 'a', 'Ana')).toBe(4);
    expect(scoreFor(scores, 'c', 'Ana')).toBe(0);
  });

  it('saves, changes and clears scores on the phone, and deletes them with the party', async () => {
    const db = await memoryDb();
    const id = await repo.createParty(db, { title: 'Whiskey night', dateTime: '2026-12-31T02:00:00Z' } as never);
    await repo.setScore(db, id, 'a', 'Ana', 4, 'Caramel');
    await repo.setScore(db, id, 'a', 'Ana', 5);
    let list = await repo.listScores(db, id);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ score: 5, note: 'Caramel' });
    await repo.setScore(db, id, 'a', 'Ana', 0);
    expect(await repo.listScores(db, id)).toHaveLength(0);
    await repo.setScore(db, id, 'b', ME, 3);
    await repo.deleteParty(db, id);
    list = await repo.listScores(db, id);
    expect(list).toHaveLength(0);
  });
});
