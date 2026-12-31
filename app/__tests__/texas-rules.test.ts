// Texas / TABC guardrails: no checkout, cart, pooled money for alcohol, or deal wording on
// the screens that touch buying or parties.
import { readFileSync } from 'fs';
import { join } from 'path';

const screen = (p: string) => readFileSync(join(__dirname, '..', 'src', 'app', p), 'utf8');
const visibleText = (src: string) =>
  [...src.matchAll(/>([^<>{}]+)</g), ...src.matchAll(/(?:label|title|placeholder|note|body|action)=["'`]([^"'`]+)["'`]/g), ...src.matchAll(/toast\(\s*[`'"]([^`'"]+)/g)]
    .map((m) => m[1].trim())
    .filter(Boolean)
    .join('\n');

const SCREENS = ['(tabs)/restock.tsx', 'party/[id]/index.tsx', 'party/[id]/claim/[itemId].tsx', 'party/[id]/extras.tsx', 'party/plan-ai.tsx', 'cocktails.tsx', 'party/[id]/drinks-set.tsx', 'party/[id]/invite/edit.tsx', 'party/[id]/invite/send.tsx', 'party/[id]/invite/guests.tsx', 'party/[id]/invite/after.tsx', 'invite/[token].tsx', 'bar-stats.tsx', 'bottle/[id].tsx', 'wishlist.tsx', 'settings.tsx', 'tried.tsx', 'privacy.tsx', 'devices.tsx'];

test.each(SCREENS)('%s has no checkout, cart, deal or pooled-money wording', (p) => {
  const text = visibleText(screen(p));
  expect(text).not.toMatch(/check ?out|place order|add to cart|\bcart\b|coupon|discount|\bdeal\b|raised|drink more|drink now/i);
});

test('claim screen never shows money', () => {
  expect(visibleText(screen('party/[id]/claim/[itemId].tsx'))).not.toMatch(/\$\d|chip in/i);
});

test('restock screen says Drinkpicks does not sell drinks, only opens store sites and shows no price', () => {
  const src = screen('(tabs)/restock.tsx');
  expect(src).toContain('NO_SALE_LINE');
  expect(src).toContain('ID_LINE');
  expect(src).not.toMatch(/storeUrl|Linking\.openURL/);
  expect(visibleText(src)).not.toMatch(/\$\d|total|tax|fee/i);
});

test('store links: plain searches on the store\'s own site, no partner claim, no price, and the list button waits for a key', () => {
  const lib = readFileSync(join(__dirname, '..', 'src', 'lib', 'instacart.ts'), 'utf8');
  const restock = screen('(tabs)/restock.tsx');
  const sheet = readFileSync(join(__dirname, '..', 'src', 'features', 'store', 'FindAtStoreSheet.tsx'), 'utf8');
  const find = readFileSync(join(__dirname, '..', 'src', 'lib', 'findAtStore.ts'), 'utf8');
  expect(sheet).toContain('NO_SALE_LINE');
  expect(sheet).toContain('ID_LINE');
  expect(visibleText(sheet) + find).not.toMatch(/\$\d|partner|check ?out|\bcart\b|cheap|\bdeal\b|affiliate/i);
  for (const text of [visibleText(restock), visibleText(screen('invite/[token].tsx')), lib]) expect(text).not.toMatch(/partner|free delivery|Instacart delivers/i);
  expect(restock).toMatch(/listReady \? <Button label="Shop on Instacart"/);
  // Hosts' and claim screens stay without store links.
  for (const f of ['party/[id]/claim/[itemId].tsx', 'party/[id]/invite/guests.tsx', 'party/[id]/index.tsx']) expect(screen(f)).not.toMatch(/instacart|FindAtStore/i);
});

test('extras screen shows the chip-in note and blocks alcohol', () => {
  const src = screen('party/[id]/extras.tsx');
  expect(src).toContain('CHIP_IN_NOTE');
  expect(src).toContain('looksLikeAlcohol');
});

test('guest invite web page: chip in is for extras only, drinks are 21+, no drink-more wording', () => {
  const dir = join(__dirname, '..', '..', 'docs', 'i');
  const html = readFileSync(join(dir, 'index.html'), 'utf8');
  const js = readFileSync(join(dir, 'app.js'), 'utf8');
  expect(html).toContain('Never for drinks');
  expect(html).toContain('21 or older');
  expect(html).toContain('Please drink responsibly');
  expect(html + js).not.toMatch(/raised|drink more|drink now|check ?out|coupon/i);
  expect(js).not.toMatch(/\.innerHTML\s*=/);
});

test('no buying in the app: store links are plain searches outside the app, and the app says it does not sell drinks', () => {
  const links = readFileSync(join(__dirname, '..', 'src', 'lib', 'links.ts'), 'utf8');
  expect(links).toMatch(/NO_SALE_LINE = 'Drinkpicks does not sell drinks or alcohol\./);
  for (const f of ['(tabs)/restock.tsx', 'invite/[token].tsx', 'party/[id]/claim/[itemId].tsx', 'party/[id]/invite/guests.tsx']) {
    expect(screen(f)).not.toMatch(/storeUrl|storeLink|Buy at|Send it as a gift/);
  }
});

test('guest invite web page: registry claims happen in the app, no store links, never a price', () => {
  const dir = join(__dirname, '..', '..', 'docs', 'i');
  const html = readFileSync(join(dir, 'index.html'), 'utf8');
  const js = readFileSync(join(dir, 'app.js'), 'utf8');
  expect(html).toContain('Claim it in Drinkpicks');
  expect(html).toContain('Drinkpicks does not sell drinks or alcohol');
  expect(js).not.toMatch(/Buy at|totalwine|specsonline|store-click/);
  // The web page never claims a bottle itself; the claim sheet sends the guest to the app.
  expect(js).not.toMatch(/reg\('claim'/);
  expect(js).toContain("'&claim='");
  expect(html + js).not.toMatch(/\$\d+(\.\d\d)? (a bottle|per bottle)|add to cart|checkout/i);
});
