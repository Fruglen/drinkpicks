import { ID_LINE, needsListNote, STORES, storeUrl } from '@/lib/links';

const items = [
  { name: 'Rémy Martin 1738', qty: 1, barItemId: 'a' },
  { name: 'Grey Goose', qty: 2, barItemId: null },
];

describe('store hand-off links', () => {
  it('builds a https link for every store with the first item encoded', () => {
    for (const s of STORES) {
      const url = storeUrl(s.id, items);
      expect(url.startsWith('https://')).toBe(true);
      expect(url).toContain(encodeURIComponent('Rémy Martin 1738'));
    }
  });

  it('opens the right site per store', () => {
    expect(storeUrl('instacart', items)).toMatch(/^https:\/\/www\.instacart\.com\//);
    expect(storeUrl('ubereats', items)).toMatch(/^https:\/\/www\.ubereats\.com\//);
    expect(storeUrl('doordash', items)).toMatch(/^https:\/\/www\.doordash\.com\//);
    expect(storeUrl('totalwine', items)).toMatch(/^https:\/\/www\.totalwine\.com\//);
    expect(storeUrl('specs', items)).toMatch(/^https:\/\/specsonline\.com\//);
  });

  it('notes the Instacart list only when there is more than one item', () => {
    expect(needsListNote('instacart', items)).toBe(true);
    expect(needsListNote('instacart', items.slice(0, 1))).toBe(false);
    expect(needsListNote('totalwine', items)).toBe(false);
  });

  it('Texas rule: links carry no price, cart or checkout', () => {
    for (const s of STORES) {
      const { pathname, search } = new URL(storeUrl(s.id, items));
      expect(pathname + search).not.toMatch(/checkout|cart|price|order/i);
    }
    expect(ID_LINE).toBe('The store checks ID. Someone 21+ shows it at pickup or at the door.');
  });
});
