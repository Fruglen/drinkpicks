import type { Party, PartyExtra } from '@/data/types';
import type { PartyItem } from '@/data/types';
import { appStoreLink, changeSummary, chipInFromExtras, cleanHandle, cleanLink, draftFromParty, draftProblems, headCount, inviteAppLink, inviteLine, inviteLink, inviteMessage, isAppleMusicLink, noReplies, payLinksFromExtras, personalLink, registryRows, suggestCover } from '@/lib/invites';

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
  expect(d.registryOn).toBe(false);
  expect(d.extraGuests).toBe(1);
  expect(draftProblems(d)).toEqual([]);
});

test('draft problems name what to fix', () => {
  const d = { ...draftFromParty(party, [], []), title: ' ', playlistUrl: 'https://spotify.com/x', poll: { question: 'Food?', options: ['Pizza', ''], multiple: false, closesAt: null, hostOnly: false } };
  expect(draftProblems(d)).toEqual(['Add a name for the invite.', 'The playlist must be an Apple Music link.', 'A poll needs a question and two answers.']);
});

test('invite message is short, with no money or drink-more wording', () => {
  const m = inviteMessage({ title: 'Game night', startsAt: party.dateTime }, 'https://x.test/i/?t=1');
  expect(m).toMatch(/^You're invited: Game night, \w{3}, \w{3} \d{1,2} · \d{1,2}(:\d\d)? (AM|PM)\nhttps:\/\/x\.test\/i\/\?t=1$/);
  expect(inviteLine({ title: 'Game night', startsAt: party.dateTime })).not.toContain('http');
  expect(m).not.toMatch(/\$|price|drink more/i);
});

test('registry rows: what is needed, and what the host already has', () => {
  const items = [
    { id: 'a', name: "Tito's", category: 'Vodka', qty: 3, source: 'needed' },
    { id: 'b', name: 'Lime juice', category: null, qty: 1, source: 'from_bar' },
    { id: 'c', name: '', category: null, qty: 0, source: 'needed' },
  ] as PartyItem[];
  const rows = registryRows(items);
  expect(rows[0]).toMatchObject({ local_item_id: 'a', qty_needed: 3, qty_host_has: 0, status: 'listed', position: 0 });
  expect(rows[1]).toMatchObject({ qty_needed: 1, qty_host_has: 1 });
  expect(rows[2]).toMatchObject({ name: 'Drink', qty_needed: 1 });
});

test('a changed time or place gives one line for the guests; other edits give none', () => {
  const a = draftFromParty(party, [], []);
  expect(changeSummary(a, { ...a, description: 'Bring cards' })).toBe('');
  const later = new Date(Date.parse(a.startsAt) + 3600_000).toISOString();
  expect(changeSummary(a, { ...a, startsAt: later })).toMatch(/^New time: /);
  expect(changeSummary(a, { ...a, placeName: 'The park' })).toBe('New place: The park');
});

test('personal link, pay handles and the Picks AI cover idea', () => {
  expect(personalLink('ab12', 'xyz')).toBe('https://fruglen.github.io/drinkpicks/i/?t=ab12&g=xyz');
  expect(cleanHandle(' @glen t ')).toBe('glent');
  const extras = [
    { id: 'e1', partyId: 'p1', label: 'Ice', amount: 5, payeeHandle: 'glen', payeeApp: 'venmo', paidBy: [] },
    { id: 'e2', partyId: 'p1', label: 'Cups', amount: 5, payeeHandle: 'glen2', payeeApp: 'venmo', paidBy: [] },
  ] as PartyExtra[];
  expect(payLinksFromExtras(extras)).toEqual([{ app: 'venmo', handle: 'glen' }]);
  expect(suggestCover({ title: "Ana's birthday", kind: 'other' } as unknown as Party)).toEqual({ color: 'rose', emoji: '🎂' });
});

test('head count leaves out guests still waiting for the host', () => {
  expect(headCount([{ answer: 'going', plusOnes: 2, approval: 'pending' }, { answer: 'going', plusOnes: 0 }])).toBe(1);
});
