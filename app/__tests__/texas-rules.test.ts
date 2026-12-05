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

test('restock screen shows the ID line and never a price', () => {
  const src = screen('(tabs)/restock.tsx');
  expect(src).toContain('ID_LINE');
  expect(visibleText(src)).not.toMatch(/\$\d|total|tax|fee/i);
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

test('every place that opens a store says Drinkpicks never sells alcohol', () => {
  expect(screen('(tabs)/restock.tsx')).toContain('NO_SALE_LINE');
  const links = readFileSync(join(__dirname, '..', 'src', 'lib', 'links.ts'), 'utf8');
  expect(links).toMatch(/NO_SALE_LINE = 'Drinkpicks never sells alcohol\. You order and pay the store/);
  const party = readFileSync(join(__dirname, '..', 'src', 'lib', 'party.ts'), 'utf8');
  expect(party).toMatch(/GIFT_NOTE = 'You pay the store, not Drinkpicks/);
});

test('guest invite web page: registry claims happen in the app, stores are linked, never a price', () => {
  const dir = join(__dirname, '..', '..', 'docs', 'i');
  const html = readFileSync(join(dir, 'index.html'), 'utf8');
  const js = readFileSync(join(dir, 'app.js'), 'utf8');
  expect(html).toContain('Claim it in Drinkpicks');
  expect(html).toContain('Drinkpicks never sells alcohol');
  expect(html).toContain('You pay the store, not Drinkpicks');
  // The web page never claims a bottle itself; the claim sheet sends the guest to the app.
  expect(js).not.toMatch(/reg\('claim'/);
  expect(js).toContain("'&claim='");
  expect(html + js).not.toMatch(/\$\d+(\.\d\d)? (a bottle|per bottle)|add to cart|checkout/i);
});
