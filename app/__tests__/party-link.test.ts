import { isPartyOver } from '@/lib/community';
import { APP_STORE_ID, APP_STORE_LIVE, APP_STORE_URL, GET_APP_URL, parsePartyLink, partyAppLink, partyLink, WEBSITE_URL } from '@/lib/links';
import { INVITE_URL } from '@/lib/share';

jest.mock('@/lib/supabase', () => ({ supabase: () => null }));

const T = '0123456789abcdef01234567';

describe('party links need the app', () => {
  it('reads the web link, the app link and a link inside a message', () => {
    expect(parsePartyLink(partyLink(T))).toBe(T);
    expect(parsePartyLink(partyAppLink(T))).toBe(T);
    expect(parsePartyLink(`Game night: see the drink list and vote in Drinkpicks. ${partyLink(T)}`)).toBe(T);
    expect(parsePartyLink(`https://fruglen.github.io/drinkpicks/p/?x=1&t=${T.toUpperCase()}`)).toBe(T);
  });

  it('does not take invite links, short or long tokens', () => {
    expect(parsePartyLink(`https://fruglen.github.io/drinkpicks/i/?t=${T}abcdef01`)).toBeNull();
    expect(parsePartyLink('drinkpicks://p/0123')).toBeNull();
    expect(parsePartyLink(`drinkpicks://p/${T}ff`)).toBeNull();
    expect(parsePartyLink('hello')).toBeNull();
  });

  it('has one App Store switch, on since Apple approved 1.0', () => {
    expect(APP_STORE_LIVE).toBe(true);
    expect(APP_STORE_URL).toBe(`https://apps.apple.com/app/id${APP_STORE_ID}`);
    expect(GET_APP_URL).toBe(APP_STORE_URL);
    expect(INVITE_URL).toBe(GET_APP_URL);
  });

  it('switches from voting to stars three hours after the party starts', () => {
    const start = Date.parse('2026-12-12T20:00:00Z');
    expect(isPartyOver(null, start)).toBe(false);
    expect(isPartyOver('2026-12-12T20:00:00Z', start + 2 * 3600 * 1000)).toBe(false);
    expect(isPartyOver('2026-12-12T20:00:00Z', start + 4 * 3600 * 1000)).toBe(true);
  });
});

describe('the web party page shows no drinks', () => {
  const fs = require('fs') as typeof import('fs');
  const path = require('path') as typeof import('path');
  const html = fs.readFileSync(path.join(__dirname, '../../docs/p/index.html'), 'utf8');
  const js = fs.readFileSync(path.join(__dirname, '../../docs/p/app.js'), 'utf8');
  const sw = fs.readFileSync(path.join(__dirname, '../../docs/app-store.js'), 'utf8');

  it('has no drink list, votes or stars', () => {
    expect(html).not.toMatch(/id="items"/);
    expect(js).not.toMatch(/vote_shared_item|rate_shared_item|\.items\b/);
  });

  it('keeps the 21+ gate and the app buttons', () => {
    expect(html).toMatch(/Are you 21 or older\?/);
    expect(html).toMatch(/id="get-app"/);
    expect(html).toMatch(/id="open-app"/);
    expect(js).toContain("'drinkpicks://p/'");
  });

  it('web switch matches the app switch', () => {
    expect(sw).toMatch(new RegExp(`live: ${APP_STORE_LIVE}`));
    expect(sw).toContain(APP_STORE_URL);
    expect(sw).toContain(WEBSITE_URL);
  });
});
