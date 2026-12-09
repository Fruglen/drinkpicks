import type { Db } from './db';
import { productPhotoFor } from './product-photos';
import * as repo from './repos';

// Sample data from the prototype files. Loaded only when the user picks "Load sample bar".
// Texas-safe: party drinks are claimed, gifted or "Needs someone". No pooled money for alcohol.
const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();
const ahead = (days: number, hour = 20) => {
  const d = new Date(Date.now() + days * DAY);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

export const SAMPLE_BAR = [
  { name: 'Rémy Martin 1738', category: 'Cognac', level: 0.15, history: [0.5, 0.32] },
  { name: 'Hennessy VS', category: 'Cognac', level: 0.6 },
  { name: 'Don Julio Blanco', category: 'Tequila', level: 0.8 },
  { name: 'Johnnie Walker Black', category: 'Whiskey', level: 0.45 },
  { name: 'Jameson', category: 'Whiskey', level: 0.9 },
  { name: 'Grey Goose', category: 'Vodka', level: 0 },
  { name: 'Baileys', category: 'Liqueur', level: 0.5 },
  { name: 'Moët Impérial', category: 'Champagne', level: 1 },
] as const;

export async function loadSampleData(db: Db): Promise<void> {
  await repo.clearSamples(db);
  const ids: Record<string, string> = {};
  for (const s of SAMPLE_BAR) {
    const history = 'history' in s ? s.history : [];
    // Level history: older readings first, so the run-out estimate has data (3 readings over 14 days).
    const first = history[0] ?? s.level;
    const item = await repo.addBarItem(db, { name: s.name, category: s.category, level: first, imageUri: productPhotoFor(s.name), sizeMl: 750, isSample: true }, ago(history.length ? 14 : 10));
    if (history[1] !== undefined) await repo.setLevel(db, item.id, history[1], 'tap', ago(7));
    if (history.length) await repo.setLevel(db, item.id, s.level, 'tap', ago(0.1));
    ids[s.name] = item.id;
  }
  await repo.syncAutoRestock(db);

  // Friends (Friends.dc.html, FriendBar.dc.html)
  const mike = await repo.addFriend(db, {
    name: 'Mike', initials: 'MO', color: '#6B1A26', partyCount: 2, isSample: true,
    bar: [
      { name: 'Macallan 12', category: 'Whiskey', level: 0.7 },
      { name: 'Casamigos Reposado', category: 'Tequila', level: 0.4 },
      { name: 'Hennessy XO', category: 'Cognac', level: 0.9 },
      { name: 'Bumbu', category: 'Rum', level: 0.55 },
      { name: 'Bombay Sapphire', category: 'Gin', level: 0.3 },
      { name: 'Veuve Clicquot', category: 'Champagne', level: 1 },
    ],
  });
  const ada = await repo.addFriend(db, {
    name: 'Ada', initials: 'AN', color: '#3D3A2E', partyCount: 1, isSample: true,
    bar: [
      { name: 'Hennessy VS', category: 'Cognac', level: 0.8 },
      { name: 'Crown Royal', category: 'Whiskey', level: 0.5 },
      { name: "Tito's Handmade Vodka", category: 'Vodka', level: 0.65 },
      { name: 'La Marca Prosecco', category: 'Sparkling', level: 1 },
    ],
  });
  const chris = await repo.addFriend(db, {
    name: 'Chris', initials: 'CT', color: '#4A2A33', partyCount: 1, isSample: true,
    bar: [
      { name: 'Casamigos Blanco', category: 'Tequila', level: 0.35 },
      { name: 'Del Maguey Vida', category: 'Mezcal', level: 0.6 },
      { name: 'Bacardí Superior', category: 'Rum', level: 0.2 },
    ],
  });
  await repo.addGroup(db, 'Family', [ada], true);
  await repo.addGroup(db, 'Weekend crew', [mike, chris], true);

  // My party (PartyPlan.dc.html), made Texas-safe.
  const game = await repo.createParty(db, { title: 'Game Night', dateTime: ahead(8), place: 'Your place', guestCount: 18, kind: 'game_night', isSample: true });
  const guests: [string, string, string, 'yes' | 'invited'][] = [
    ['Mike', 'MO', '#6B1A26', 'yes'], ['Ada', 'AN', '#3D3A2E', 'yes'], ['Chris', 'CT', '#4A2A33', 'yes'],
  ];
  for (const [name, initials, color, rsvp] of guests) await repo.addGuest(db, game, { name, initials, color, rsvp });
  for (let n = 0; n < 9; n++) await repo.addGuest(db, game, { name: `Guest ${n + 1}`, initials: `G${n + 1}`, rsvp: 'yes' });
  for (let n = 0; n < 6; n++) await repo.addGuest(db, game, { name: `Invitee ${n + 1}`, initials: `I${n + 1}`, rsvp: 'invited' });
  await repo.addItem(db, game, { name: 'Rémy Martin 1738', category: 'Cognac', imageKey: null, source: 'needed' });
  await repo.addItem(db, game, { name: 'Moët Impérial', category: 'Champagne', imageKey: null, qty: 2, source: 'needed' });
  await repo.addItem(db, game, { name: 'Don Julio Blanco', category: 'Tequila', imageKey: null, source: 'from_bar', barItemId: ids['Don Julio Blanco'] });
  await repo.addItem(db, game, { name: 'Jameson', category: 'Whiskey', imageKey: null, source: 'from_bar', barItemId: ids['Jameson'] });
  await repo.addItem(db, game, { name: 'Hennessy VS', category: 'Cognac', imageKey: null, source: 'claimed', claimedBy: 'Ada' });
  await repo.addItem(db, game, { name: 'Ginger beer', category: 'Mixer', qty: 24, unit: 'cans', source: 'claimed', claimedBy: 'Chris' });
  await repo.addItem(db, game, { name: 'Limes and ice', category: 'Supplies', source: 'claimed', claimedBy: 'Mike' });
  await repo.addSuggestion(db, game, 'Casamigos Reposado', 'Chris', 5);
  await repo.addSuggestion(db, game, 'Crown Royal', 'Ada', 3);
  await repo.addSuggestion(db, game, 'Aperol', 'Mike', 2);
  await repo.addExtra(db, game, { label: 'Wings and snacks', amount: 60, payeeHandle: 'your-venmo', payeeApp: 'venmo' });
  await repo.addExtra(db, game, { label: 'Ice, cups and mixers', amount: 25, payeeHandle: 'your-venmo', payeeApp: 'venmo' });

  // I'm invited
  const house = await repo.createParty(db, { title: "Ada's Housewarming", dateTime: ahead(15), place: "Ada's place", hostName: 'Ada', isMine: false, guestCount: 22, kind: 'other', kindLabel: 'Housewarming', isSample: true });
  await repo.addItem(db, house, { name: 'La Marca Prosecco', category: 'Sparkling', imageKey: null, qty: 3, source: 'needed' });
  await repo.addItem(db, house, { name: "Tito's Handmade Vodka", category: 'Vodka', imageKey: null, source: 'from_bar' });
  await repo.addSuggestion(db, house, 'Aperol', 'Mike', 4);

  // Friends' past parties (PastParty.dc.html)
  const thirty = await repo.createParty(db, { title: "Mike's 30th", dateTime: ago(13), place: "Mike's place", hostName: 'Mike', isMine: false, guestCount: 40, kind: 'birthday', isSample: true });
  const past: [string, string | null, number, string | null, boolean][] = [
    ['Rémy Martin 1738', null, 3, 'bottles', true], ['Casamigos Blanco', null, 4, 'bottles', true], ['Hennessy VS', null, 3, 'bottles', false],
    ['Moët Impérial', null, 6, 'bottles', false], ['Crown Royal', null, 2, 'bottles', false], ["Tito's Handmade Vodka", null, 2, 'bottles', false],
    ['Red wine', null, 6, 'bottles', false], ['Ginger beer', null, 24, 'cans', true], ['Limes and ice', null, 4, 'bags ice', false],
  ];
  for (const [name, imageKey, qty, unit, wentFast] of past) await repo.addItem(db, thirty, { name, imageKey, qty, unit, wentFast, source: 'from_bar' });
  const fg = await repo.createParty(db, { title: "Chris's Friendsgiving", dateTime: ago(8), place: "Chris's place", hostName: 'Chris', isMine: false, guestCount: 15, kind: 'other', kindLabel: 'Friendsgiving', isSample: true });
  const fgItems: [string, string | null, number, string, boolean][] = [
    ['Casamigos Blanco', null, 2, 'bottles', true], ['Red wine', null, 5, 'bottles', false], ['La Marca Prosecco', null, 3, 'bottles', true],
    ['Crown Royal', null, 1, 'bottle', false], ['Sparkling water', null, 12, 'cans', false], ['Ice', null, 3, 'bags', false],
  ];
  for (const [name, imageKey, qty, unit, wentFast] of fgItems) await repo.addItem(db, fg, { name, imageKey, qty, unit, wentFast, source: 'from_bar' });
}
