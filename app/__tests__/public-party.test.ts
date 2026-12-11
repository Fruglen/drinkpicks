import { joinProblem, openToBring } from '@/lib/community';
import { SHOW_STORE_QUOTES, STORE_OFFERS_ON } from '@/lib/flags';
import { mergeMessages, offerLine, PERMIT_RE, readyDays, storeFormProblem } from '@/lib/stores';

jest.mock('@/lib/supabase', () => ({ supabase: () => null }));

describe('public parties: bring a drink', () => {
  it('counts what is still open, leaving my own claim in', () => {
    expect(openToBring({ qty: 2, claimed: 0, mine: 0, covered: false })).toBe(2);
    expect(openToBring({ qty: 2, claimed: 1, mine: 1, covered: false })).toBe(2);
    expect(openToBring({ qty: 2, claimed: 2, mine: 0, covered: false })).toBe(0);
    expect(openToBring({ qty: 24, claimed: 30, mine: 0, covered: false })).toBe(0);
  });
  it('never opens a drink the host already has', () => {
    expect(openToBring({ qty: 5, claimed: 0, mine: 0, covered: true })).toBe(0);
  });
  it('turns server errors into plain words', () => {
    expect(joinProblem({ message: 'Someone is already bringing all of this one' })).toBe('Someone is already bringing all of this one.');
    expect(joinProblem({ message: 'Too many requests today. Try again tomorrow.' })).toBe('Too many requests today. Try again tomorrow.');
    expect(joinProblem({ message: 'Not found' })).toBe('This party is no longer shared.');
    expect(joinProblem(new Error('network'))).toMatch(/connection/);
  });
});

describe('store offers', () => {
  it('stays off until the server change and the legal check', () => {
    expect(STORE_OFFERS_ON).toBe(false);
    expect(SHOW_STORE_QUOTES).toBe(false);
  });
  it('takes TABC permit numbers as printed and refuses made-up ones', () => {
    for (const ok of ['P123456', 'BG-123456', 'mb 1234567', 'BQ0012345']) expect(PERMIT_RE.test(ok)).toBe(true);
    for (const bad of ['', '123456', 'not a permit', 'P12', 'ABCD123456']) expect(PERMIT_RE.test(bad)).toBe(false);
  });
  it('says what is missing from the store form', () => {
    const f = { name: 'Elm Liquor', permit: 'P123456', address: '400 Elm St, Dallas', city: 'Dallas', phone: '' };
    expect(storeFormProblem(f)).toBeNull();
    expect(storeFormProblem({ ...f, permit: 'x' })).toMatch(/TABC/);
    expect(storeFormProblem({ ...f, city: '' })).toMatch(/city/);
  });
  it('merges chat messages once each, oldest first', () => {
    const a = { id: 1, mine: true, body: 'hi', at: '' };
    const b = { id: 2, mine: false, body: 'yes', at: '' };
    expect(mergeMessages([a], [a, b]).map((m) => m.id)).toEqual([1, 2]);
    expect(mergeMessages([b], [a]).map((m) => m.id)).toEqual([1, 2]);
  });
  it('shows a price only when the switch allows it', () => {
    const day = (d: string) => d;
    expect(offerLine({ ready_by: '2026-12-18', quote_total: 89.5 }, false, day)).toBe('Ready 2026-12-18');
    expect(offerLine({ ready_by: null, quote_total: 89.5 }, true, day)).toBe('$89.50 for the list');
  });
  it('offers ready days from today through the party day', () => {
    const today = new Date(2026, 11, 11, 9);
    expect(readyDays('2026-12-13', today)).toEqual(['2026-12-11', '2026-12-12', '2026-12-13']);
    expect(readyDays(null, today)).toHaveLength(14);
  });
});
