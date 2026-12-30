/** @jest-environment node */
import type { BarItem, Party, PartyItem } from '@/data/types';
import { buildShared, chatChanges, countdownFor, parseAnswers, SHOW_BEFORE_MS } from '@/lib/native-extras';

const now = Date.parse('2026-12-31T12:00:00Z');
const bottle = (name: string, level: number) => ({ id: name, name, level, pricePaid: 99, notes: 'secret' }) as BarItem;
const party = (id: string, hours: number, more: Partial<Party> = {}) => ({ id, title: `Party ${id}`, dateTime: new Date(now + hours * 3_600_000).toISOString(), isMine: true, isSample: false, place: '1 Main St', ...more }) as Party;
const drink = (id: string, source: PartyItem['source'], claimedBy: string | null = null) => ({ id, name: `Drink ${id}`, qty: 1, unit: null, source, claimedBy }) as PartyItem;
const base = { me: 'Maya', bar: [bottle('Gin', 0.1), bottle('Rum', 1), bottle('Rye', 0)], parties: [party('b', 30), party('a', 8), party('old', -4)], items: { a: [drink('1', 'needed'), drink('2', 'claimed', 'Sam'), drink('3', 'from_bar')] }, locked: false, now };

describe('what the widget and iMessage app get', () => {
  it('counts low bottles, emptiest first, and the next parties', () => {
    const s = buildShared(base);
    expect([s.lowCount, s.low, s.parties.map((p) => p.id)]).toEqual([2, ['Rye', 'Gin'], ['a', 'b']]);
    expect(s.parties[0].items.map((i) => [i.covered, i.by])).toEqual([[false, null], [true, 'Sam'], [true, null]]);
  });
  it('never holds prices, notes or addresses', () => {
    expect(JSON.stringify(buildShared(base))).not.toMatch(/99|secret|Main St/);
  });
  it('hides names when App Lock is on', () => {
    const text = JSON.stringify(buildShared({ ...base, locked: true }));
    expect(text).toContain('"lowCount":2');
    expect(text).not.toMatch(/Rye|Gin|Party a|Drink|Sam/);
  });
});

describe('countdown', () => {
  it('waits until six hours before, then shows right away', () => {
    const s = buildShared(base);
    expect(countdownFor(s, now)).toMatchObject({ partyId: 'a', covered: 2, total: 3, showAt: s.parties[0].at - SHOW_BEFORE_MS });
    expect(countdownFor(s, now + 5 * 3_600_000)?.showAt).toBe(now + 5 * 3_600_000);
    expect(countdownFor(buildShared({ ...base, parties: [] }), now)).toBeNull();
  });
});

describe('answers from the group chat', () => {
  const items = base.items.a;
  it('claims, gives back, and leaves the host\'s own bottles alone', () => {
    const r = chatChanges(items, [{ id: '1', by: 'Lee', at: 5 }, { id: '2', by: '', at: 6 }, { id: '3', by: 'Lee', at: 7 }, { id: 'nope', by: 'Lee', at: 8 }], {});
    expect(r.changes).toEqual([{ id: '1', by: 'Lee' }, { id: '2', by: null }]);
  });
  it('counts each answer once', () => {
    const first = chatChanges(items, [{ id: '1', by: 'Lee', at: 5 }], {});
    expect(chatChanges(items, [{ id: '1', by: 'Lee', at: 5 }], first.seen).changes).toEqual([]);
  });
  it('ignores broken data', () => {
    expect(parseAnswers('nope')).toEqual([]);
    expect(parseAnswers('[{"id":1},null,{"id":"1","by":"Lee","at":2}]')).toHaveLength(1);
  });
});
