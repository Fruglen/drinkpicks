jest.mock('@/lib/push', () => ({ currentPushToken: jest.fn(async () => null), enablePush: jest.fn(async () => null) }));
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() } }));
jest.mock('@/lib/community', () => ({ deviceKey: async () => 'k'.repeat(20) }));

import { parseInviteLink } from '@/lib/inviteGuest';

const T = '0123456789abcdef0123456789abcdef';
const ITEM = '11111111-2222-4333-8444-555555555555';
const EDIT = 'E'.repeat(43);

test('reads the web link with the bottle and who the guest is', () => {
  expect(parseInviteLink(`https://fruglen.github.io/drinkpicks/i/?t=${T}&claim=${ITEM}&e=${EDIT}`)).toEqual({ token: T, claim: ITEM, edit: EDIT, personal: null });
});

test('reads the website link and the older GitHub one', () => {
  for (const base of ['https://drinkpicks.vercel.app/i?t=', 'https://drinkpicks.vercel.app/i/?t=', 'https://fruglen.github.io/drinkpicks/i/?t=']) {
    expect(parseInviteLink(`${base}${T}&claim=${ITEM}`)).toMatchObject({ token: T, claim: ITEM });
  }
});

test('reads the app link, and a link inside a longer message', () => {
  expect(parseInviteLink(`drinkpicks://invite/${T}?claim=${ITEM}`)).toMatchObject({ token: T, claim: ITEM });
  expect(parseInviteLink(`Come to my party! https://fruglen.github.io/drinkpicks/i/?t=${T} see you`)).toMatchObject({ token: T, claim: null, edit: null });
});

test('ignores bad parts and other links', () => {
  expect(parseInviteLink(`drinkpicks://invite/${T}?claim=nope&e=short`)).toMatchObject({ claim: null, edit: null });
  expect(parseInviteLink('https://example.com/?t=abc')).toBeNull();
  expect(parseInviteLink('hello')).toBeNull();
});
