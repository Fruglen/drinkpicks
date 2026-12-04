import { looksLikeAlcohol, coverage, coverageLine, extrasLine, inviteText, isPast, itemNote, itemTitle, payUrl, rsvpCounts, shareOf } from '@/lib/party';

const it = (source: 'from_bar' | 'claimed' | 'gifted' | 'needed', claimedBy: string | null = null, extra: Partial<{ name: string; qty: number; unit: string | null }> = {}) => ({
  name: 'Jameson', qty: 1, unit: null, source, claimedBy, ...extra,
});

describe('party coverage', () => {
  test('counts every source except needed as covered', () => {
    const items = [it('from_bar'), it('claimed', 'Ada'), it('gifted', 'Mike'), it('needed'), it('needed')];
    expect(coverage(items)).toEqual({ covered: 3, total: 5, value: 0.6 });
    expect(coverageLine(items)).toBe('3 of 5 drinks covered');
    expect(coverageLine([])).toBe('No drinks on the list yet');
  });

  test('item notes never mention money', () => {
    expect(itemNote(it('from_bar'), 'Glen')).toBe('From your bar');
    expect(itemNote(it('from_bar'), 'Glen', 'Ada')).toBe("From Ada's bar");
    expect(itemNote(it('claimed', 'Ada'), 'Glen')).toBe('Ada is bringing it');
    expect(itemNote(it('claimed', 'Glen'), 'Glen')).toBe("You're bringing it");
    expect(itemNote(it('gifted', 'Mike'), 'Glen')).toBe('Mike is gifting it');
    expect(itemNote(it('needed'), 'Glen')).toBe('Needs someone');
  });

  test('item titles show quantity and unit', () => {
    expect(itemTitle(it('needed'))).toBe('Jameson');
    expect(itemTitle(it('needed', null, { unit: 'bottle' }))).toBe('Jameson');
    expect(itemTitle(it('needed', null, { name: 'Moët', qty: 2 }))).toBe('Moët × 2');
    expect(itemTitle(it('needed', null, { name: 'Ginger beer', qty: 24, unit: 'cans' }))).toBe('Ginger beer × 24 cans');
  });
});

test('past parties', () => {
  const now = Date.parse('2026-12-04T20:00:00Z');
  expect(isPast({ dateTime: '2026-12-04T10:00:00Z' }, now)).toBe(false);
  expect(isPast({ dateTime: '2026-12-03T20:00:00Z' }, now)).toBe(true);
  expect(isPast({ dateTime: '2026-12-10T20:00:00Z' }, now)).toBe(false);
});

test('rsvp counts', () => {
  expect(rsvpCounts([{ rsvp: 'yes' }, { rsvp: 'yes' }, { rsvp: 'maybe' }, { rsvp: 'invited' }, { rsvp: 'no' }])).toEqual({ going: 2, maybe: 1, waiting: 1 });
});

describe('chip-in pay links', () => {
  test('venmo opens a pay link with amount and note', () => {
    const u = new URL(payUrl('venmo', '@glen-f', 12.5, 'Wings and snacks'));
    expect(u.hostname).toBe('venmo.com');
    expect(u.pathname).toBe('/glen-f');
    expect(u.searchParams.get('txn')).toBe('pay');
    expect(u.searchParams.get('amount')).toBe('12.50');
    expect(u.searchParams.get('note')).toBe('Wings and snacks');
  });
  test('cash app uses the $cashtag link', () => {
    expect(payUrl('cashapp', '$glenf', 10, 'Ice')).toBe('https://cash.app/$glenf/10.00');
  });
  test('even share rounds up to the cent', () => {
    expect(shareOf(60, 18)).toBe(3.34);
    expect(shareOf(25, 0)).toBe(25);
  });
  test('extras line names food and supplies only', () => {
    expect(extrasLine([])).toBe('No extras yet');
    expect(extrasLine([{ amount: 60, paidBy: [] }, { amount: 25, paidBy: [] }])).toBe('$85 of food and supplies');
  });
});

describe('invite text (Texas rules)', () => {
  const text = inviteText(
    { title: 'Game Night', dateTime: '2026-12-12T02:00:00Z', place: 'Your place' },
    [it('needed', null, { name: 'Moët', qty: 2 }), it('claimed', 'Ada', { name: 'Hennessy VS' })],
    'Glen',
  );
  test('lists drinks and who covers them', () => {
    expect(text).toContain("You're invited: Game Night");
    expect(text).toContain('• Moët × 2: Needs someone');
    expect(text).toContain('• Hennessy VS: Ada is bringing it');
    expect(text).toContain('1 drink needs someone');
  });
  test('has the 21+ and responsible lines, and no money words', () => {
    expect(text).toContain('Must be 21+');
    expect(text).toContain('Please drink responsibly');
    expect(text).not.toMatch(/\$|raised|price|pay|checkout|order/i);
  });
});

test('extras cannot be for alcohol', () => {
  for (const bad of ['Tequila', 'wine for dinner', 'Beer run', 'Drinks', 'Champagne toast', 'Whiskey', 'bottles']) expect(looksLikeAlcohol(bad)).toBe(true);
  for (const ok of ['Wings and snacks', 'Ice, cups and mixers', 'Venue', 'Pizza', 'Ginger beer', 'Root beer']) expect(looksLikeAlcohol(ok)).toBe(false);
});
