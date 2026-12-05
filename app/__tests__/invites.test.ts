import type { Party, PartyExtra } from '@/data/types';
import { appStoreLink, chipInFromExtras, cleanLink, draftFromParty, draftProblems, headCount, inviteAppLink, inviteLine, inviteLink, inviteMessage, isAppleMusicLink, noReplies } from '@/lib/invites';

const party = { id: 'p1', title: 'Game night', dateTime: '2026-12-12T20:00:00.000Z', place: 'Your place', hostName: 'Glen' } as unknown as Party;

test('one link per invite, on the site, with the token', () => {
  expect(inviteLink('ab12')).toBe('https://fruglen.github.io/drinkpicks/i/?t=ab12');
  expect(inviteAppLink('ab12')).toBe('drinkpicks://invite/ab12');
});

test('App Store link carries the campaign, and pt only when given', () => {
  expect(appStoreLink('invite')).toBe('https://apps.apple.com/app/apple-store/id6843288485?ct=invite');
  expect(appStoreLink('invite', '123')).toContain('pt=123');
});

test('playlist must be an Apple Music link', () => {
  expect(isAppleMusicLink('https://music.apple.com/us/playlist/x/pl.1')).toBe(true);
  expect(isAppleMusicLink('https://open.spotify.com/playlist/1')).toBe(false);
  expect(isAppleMusicLink('http://music.apple.com/us/playlist/x')).toBe(false);
});

test('links are https only', () => {
  expect(cleanLink('maps.apple.com/?q=park')).toBe('https://maps.apple.com/?q=park');
  expect(cleanLink('http://example.com')).toBeNull();
  expect(cleanLink('javascript:alert(1)')).toBeNull();
  expect(cleanLink('  ')).toBeNull();
});

test('head count includes plus-ones', () => {
  const rs = [
    { answer: 'going' as const, plusOnes: 1 },
    { answer: 'going' as const, plusOnes: 0 },
    { answer: 'maybe' as const, plusOnes: 1 },
    { answer: 'cant' as const, plusOnes: 0 },
  ];
  expect(headCount(rs)).toBe(3);
  expect(headCount(rs, 'maybe')).toBe(2);
});

test('no replies matches guests by first name', () => {
  expect(noReplies([{ name: 'Chris Taylor' }, { name: 'Ana' }, { name: ' ' }], [{ name: 'chris t.' }])).toEqual(['Ana']);
});

test('chip in comes from extras only, rounded and capped', () => {
  const extras = [{ id: 'e', partyId: 'p1', label: 'Ice and cups', amount: 12.345, payeeHandle: 'glen', payeeApp: 'venmo', paidBy: [] }] as PartyExtra[];
  expect(chipInFromExtras(extras)).toEqual([{ label: 'Ice and cups', amount: 12.35, app: 'venmo', handle: 'glen' }]);
});

test('draft starts from the party and is ready to send', () => {
  const d = draftFromParty(party, [], []);
  expect(d.title).toBe('Game night');
  expect(d.placeName).toBe("Glen's place");
  expect(d.showDrinks).toBe(false);
  expect(d.plusOnes).toBe(1);
  expect(draftProblems(d)).toEqual([]);
});

test('draft problems name what to fix', () => {
  const d = { ...draftFromParty(party, [], []), title: ' ', playlistUrl: 'https://spotify.com/x', poll: { question: 'Food?', options: ['Pizza', ''] } };
  expect(draftProblems(d)).toEqual(['Add a name for the invite.', 'The playlist must be an Apple Music link.', 'A poll needs a question and two answers.']);
});

test('invite message is short, with no money or drink-more wording', () => {
  const m = inviteMessage({ title: 'Game night', startsAt: party.dateTime }, 'https://x.test/i/?t=1');
  expect(m).toMatch(/^You're invited: Game night, \w{3}, \w{3} \d{1,2} · \d{1,2}(:\d\d)? (AM|PM)\nhttps:\/\/x\.test\/i\/\?t=1$/);
  expect(inviteLine({ title: 'Game night', startsAt: party.dateTime })).not.toContain('http');
  expect(m).not.toMatch(/\$|price|drink more/i);
});
