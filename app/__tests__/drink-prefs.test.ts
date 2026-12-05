import { cleanPrefs, prefLabel, prefSummary } from '@/lib/drink-prefs';
import { linkEndsAt } from '@/lib/invites';

test('only known drink kinds, each once, in list order', () => {
  expect(cleanPrefs(['gin', 'beer', 'gin', 'absinthe', 7])).toEqual(['beer', 'gin']);
  expect(cleanPrefs(null)).toEqual([]);
  expect(prefLabel('na')).toBe('Non-alcoholic');
});

test('summary counts Going and Maybe guests the host approved, most liked first', () => {
  const s = prefSummary([
    { answer: 'going', approval: 'approved', drinks: ['beer', 'wine'] },
    { answer: 'maybe', approval: 'approved', drinks: ['wine', 'na'] },
    { answer: 'going', approval: 'approved', drinks: ['wine'] },
    { answer: 'cant', approval: 'approved', drinks: ['beer', 'beer'] },
    { answer: 'going', approval: 'pending', drinks: ['beer'] },
    { answer: 'invited', drinks: ['gin'] },
  ]);
  expect(s).toEqual([
    { id: 'wine', label: 'Wine', count: 3 },
    { id: 'beer', label: 'Beer', count: 1 },
    { id: 'na', label: 'Non-alcoholic', count: 1 },
  ]);
});

test('share link works until 30 days after the party unless the host set a date', () => {
  expect(linkEndsAt({ link_expires_at: null, starts_at: '2026-12-10T20:00:00.000Z', ends_at: null })).toBe('2027-01-10T20:00:00.000Z');
  expect(linkEndsAt({ link_expires_at: null, starts_at: '2026-12-10T20:00:00.000Z', ends_at: '2026-12-11T02:00:00.000Z' })).toBe('2027-01-10T02:00:00.000Z');
  expect(linkEndsAt({ link_expires_at: '2026-12-12T00:00:00.000Z', starts_at: '2026-12-10T20:00:00.000Z', ends_at: null })).toBe('2026-12-12T00:00:00.000Z');
});
