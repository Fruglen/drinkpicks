// Finds a product photo on Open Food Facts for each bottle in the built-in catalog.
// Writes src/data/catalog-images.json: { "<catalog name>": "<photo url>" }.
// Photos on Open Food Facts are CC BY-SA; the app credits them (OFF_ATTRIBUTION).
// Uses OFF's search service (search.openfoodfacts.org), one search every 1.5 s.
// Run: node tools/catalog-images.mjs            (only bottles without a photo yet)
//      node tools/catalog-images.mjs --all      (search every bottle again)
//      node tools/catalog-images.mjs --only "Hennessy VS"
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(root, 'src/data/catalog-images.json');
const UA = 'Drinkpicks/1.0 (https://github.com/Fruglen/drinkpicks)';
const GAP_MS = 1500;

// Read the catalog's names and brands straight from catalog.ts (c('Name', 'Brand', ...) and p(...)).
const src = readFileSync(path.join(root, 'src/data/catalog.ts'), 'utf8');
const str = String.raw`'((?:\\'|[^'])*)'|"([^"]*)"`;
const entry = new RegExp(String.raw`^\s+[cp]\(\s*(?:${str})\s*,\s*(?:${str})`, 'gm');
const bottles = [...src.matchAll(entry)].map((m) => ({ name: (m[1] ?? m[2]).replace(/\\'/g, "'"), brand: (m[3] ?? m[4]).replace(/\\'/g, "'") }));

const norm = (s) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’'`´.]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const toks = (s) => norm(s).split(' ').filter(Boolean);
const NOISE = new Set(['the', 'and', 'of', 'de', 'la', 'le', 'by']);
// Words that just say what the drink is. They may be in the product name without meaning another bottle.
const KIND = new Set(['ml', 'cl', 'l', 'vol', 'alc', 'proof', 'bottle', 'can', 'cans', 'pack', 'oz', 'fl', 'year', 'years', 'yr', 'yo', 'old', 'aged',
  'cognac', 'whisky', 'whiskey', 'bourbon', 'scotch', 'kentucky', 'straight', 'single', 'malt', 'blended', 'tequila', 'mezcal', 'vodka', 'gin', 'london', 'dry',
  'rum', 'liqueur', 'liquor', 'champagne', 'brut', 'wine', 'red', 'white', 'beer', 'lager', 'ale', 'pilsner', 'cider', 'hard', 'seltzer', 'sparkling', 'original', 'premium', 'label', 'imported']);
// Checked by eye and found wrong or poor: another product (a can, a cocktail pod, a food, a box, another bottling),
// or a photo of a store shelf, a table or a sideways label.
const WRONG = new Set([
  '9343496002044', '0850054919359', '8930472528462', '0082000796206', '5035766044062', '0021136180794', '0674545000322', '0813497006147',
  '4771459693896', '0083783375251', '0085000034293', '0635985548904', '5000196000551', '0080660953151', '7640175740047', '4744429011167',
]);
// Extra words that mean a different product (a cocktail, a food made with the drink, another flavour).
const BAN = new Set(['cola', 'coke', 'cocktail', 'cocktails', 'espresso', 'martini', 'margarita', 'mojito', 'pink', 'rose', 'nectar', 'mince', 'pie', 'pies', 'cake',
  'chocolate', 'chocolates', 'balado', 'chips', 'sauce', 'lemonade', 'tea', 'zero', 'free', 'flavored', 'flavoured', 'peach', 'mango', 'lime', 'lemon', 'cherry',
  'vanilla', 'honey', 'apple', 'cinnamon', 'coffee', 'cream', 'gift', 'set', 'miniature', 'minis', 'glass', 'gebackmischung', 'stars', 'ready', 'drink', 'spritz', 'mix', 'mixer', 'tonic', 'soda']);

/** How well an OFF product fits a catalog bottle. 0 means it is a different bottle. */
const brandText = (p) => (Array.isArray(p.brands) ? p.brands : [p.brands ?? '']).map((x) => String(x).replace(/^[a-z]{2}:/, '')).join(' ');

function score(b, p) {
  p = { ...p, brands: brandText(p) };
  const hay = new Set(toks(`${p.brands ?? ''} ${p.product_name ?? ''}`));
  const joined = norm(`${p.brands ?? ''} ${p.product_name ?? ''}`).replace(/ /g, '');
  const brandToks = toks(b.brand);
  const brandHit = brandToks.every((t) => hay.has(t)) || joined.includes(brandToks.join(''));
  if (!brandHit) return 0;
  const rest = toks(b.name).filter((t) => !brandToks.includes(t) && !NOISE.has(t));
  const hits = rest.filter((t) => hay.has(t) || joined.includes(t)).length;
  // Every word of the name must be there ("Hennessy VS" must not take a "Hennessy XO" photo).
  if (hits < rest.length) return 0;
  // Extra words in the product name ("Honey", "Rye", "Apple") may mean a different bottle.
  const extra = toks(p.product_name ?? '').filter((t) => !brandToks.includes(t) && !rest.includes(t) && !/^\d+(ml|cl|l)?$/.test(t) && !KIND.has(t));
  if (extra.length > 4 || extra.some((t) => BAN.has(t) || /^\d+pk$|^zer0$/.test(t))) return 0;
  if (WRONG.has(p.code)) return 0;
  // Must be a drink. Alcohol-free versions only for alcohol-free bottles.
  const cats = (p.categories_tags ?? []).join(' ');
  if (cats && !/beverages|drinks|alcohol|spirits|wines|beers|ciders|liqueurs/.test(cats)) return 0;
  const nonAlc = /non-alcoholic|alcohol-free|0-0/.test(cats) || /\b0[.,]0\b|alcohol free|non[- ]alcoholic/i.test(p.product_name ?? '');
  if (nonAlc !== /0\.0|non-alcoholic|alcohol-free/i.test(b.name)) return 0;
  return 10 - extra.length + Math.min(Math.log10((p.unique_scans_n ?? 0) + 1), 3);
}

async function query(q, size = 40) {
  const url = `https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&page_size=${size}&fields=code,product_name,brands,image_front_url,unique_scans_n,categories_tags`;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) });
      if (res.status === 429 || res.status >= 500) {
        await new Promise((r) => setTimeout(r, 10000));
        continue;
      }
      if (!res.ok) return [];
      return (await res.json()).hits ?? [];
    } catch {
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
  return [];
}

/** OFF's older full-text search: slow, but it finds some bottles the new one misses. */
async function legacy(q) {
  try {
    const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=40&fields=code,product_name,brands,image_front_url,unique_scans_n,categories_tags`;
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(60000) });
    return res.ok ? ((await res.json()).products ?? []) : [];
  } catch {
    return [];
  }
}

async function search(b) {
  const full = b.name.toLowerCase().includes(b.brand.toLowerCase()) ? b.name : `${b.brand} ${b.name}`;
  // The whole name first. If nothing fits, every product of the brand (the search can rank the right one low).
  let hits = await query(full);
  if (!hits.some((p) => p.image_front_url && score(b, p) > 0)) {
    await new Promise((r) => setTimeout(r, GAP_MS));
    hits = [...hits, ...(await query(`"${b.brand}"`, 100)), ...(await legacy(full))];
  }
  const best = hits
    .filter((p) => p.image_front_url && p.product_name)
    .map((p) => ({ p, s: score(b, p) }))
    .filter((x) => x.s > 0)
    .sort((x, y) => y.s - x.s)[0];
  return best ? { url: best.p.image_front_url.replace(/\.(\d+|full)\.jpg$/, '.400.jpg'), from: `${brandText(best.p)} / ${best.p.product_name} (${best.p.code})` } : null;
}

const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const map = existsSync(OUT) && !args.includes('--all') ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
// No photo for these: the name is also a food word ("bumbu" is Indonesian spice paste, "Pacifico" a salt), or
// every photo found was checked by eye and was poor (a shelf, a price-tagged pack, another flavour, cut off).
const SKIP = new Set(['Bumbu', 'Pacifico', 'Blue Moon Belgian White', 'Guinness Draught', 'Strongbow', 'Topo Chico Hard Seltzer']);
for (const n of SKIP) delete map[n];
const todo = bottles.filter((b) => !SKIP.has(b.name)).filter((b) => (only ? b.name === only : !(b.name in map)));
console.log(`${bottles.length} bottles in the catalog, searching ${todo.length}.`);
let found = 0;
for (const [i, b] of todo.entries()) {
  if (i > 0) await new Promise((r) => setTimeout(r, GAP_MS));
  const hit = await search(b);
  if (hit) {
    map[b.name] = hit.url;
    found++;
  } else delete map[b.name];
  console.log(`${hit ? 'OK  ' : 'none'} ${b.name}${hit ? `  <- ${hit.from}` : ''}`);
  // Save as we go, sorted, so a stopped run keeps what it found.
  writeFileSync(OUT, JSON.stringify(Object.fromEntries(Object.entries(map).sort(([a], [b]) => a.localeCompare(b))), null, 2) + '\n');
}
console.log(`Found ${found} of ${todo.length}. ${Object.keys(map).length} photos in ${path.relative(root, OUT)}.`);
