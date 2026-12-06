#!/usr/bin/env node
// Builds assets/data/drinks.tsv: the world drinks library that ships inside the app.
// Search and barcode scans use it on the phone, offline, with no paid service.
//
// Free, open sources (nothing paid, no API keys):
// 1. Open Food Facts (openfoodfacts.org): every drink in its full export (beer, wine, spirits, cider,
//    liqueur, sake, mixers), with barcodes. Open Database License (ODbL); photos CC BY-SA.
//    The export is about 1 GB gzipped; it is streamed and filtered, never saved whole.
// 2. Wikidata (wikidata.org): every item that is an alcoholic drink (beers, wines, spirits brands). CC0.
// 3. The Oregon Liquor & Cannabis Commission list already in src/data/drink-library.json (public record).
// We keep facts only: name, maker, kind, size, ABV, barcodes, country and a photo id. No prices.
//
// Run:   node tools/build-world-drinks.mjs
// Cache: DRINKS_CACHE=/some/dir reuses off-drinks.jsonl and wikidata-all.json from an earlier run.
import { createGunzip } from 'node:zlib';
import { Readable } from 'node:stream';
import { createInterface } from 'node:readline';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'assets', 'data', 'drinks.tsv');
const CACHE = process.env.DRINKS_CACHE ?? null;
const UA = { 'User-Agent': 'Drinkpicks/1.0 (https://github.com/Fruglen/drinkpicks)' };

// ---------- 1. Open Food Facts ----------
const OFF_URL = 'https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz';
const OFF_KEEP = /en:(alcoholic-beverages|beers|wines|spirits|ciders|liqueurs|meads|sakes|non-alcoholic-beers|alcohol-free-beers|non-alcoholic-wines|alcohol-free-wines|tonic-waters?|ginger-beers?|cocktail-mixers|bitters|aperitifs?|vermouths?|hard-seltzers?|liquors?|distilled-beverages)\b/;
const OFF_COLS = ['code', 'product_name', 'generic_name', 'brands', 'categories_tags', 'quantity', 'countries_tags', 'alcohol_100g', 'image_small_url', 'image_url', 'main_category'];

async function offRows() {
  const cached = CACHE && join(CACHE, 'off-drinks.jsonl');
  if (cached && existsSync(cached)) return readFileSync(cached, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const res = await fetch(OFF_URL, { headers: UA });
  if (!res.ok) throw new Error(`Open Food Facts ${res.status}`);
  const rl = createInterface({ input: Readable.fromWeb(res.body).pipe(createGunzip()), crlfDelay: Infinity });
  const rows = [];
  let idx = null;
  for await (const line of rl) {
    if (!idx) {
      const head = line.split('\t');
      idx = OFF_COLS.map((c) => head.indexOf(c));
      continue;
    }
    const f = line.split('\t');
    if (!OFF_KEEP.test(f[idx[4]] ?? '')) continue;
    const o = {};
    OFF_COLS.forEach((c, i) => {
      if (f[idx[i]]) o[c] = f[idx[i]];
    });
    rows.push(o);
  }
  if (cached) writeFileSync(cached, rows.map((r) => JSON.stringify(r)).join('\n'));
  return rows;
}

// ---------- 2. Wikidata ----------
const WD_QUERY = `SELECT ?i ?iLabel ?cls ?clsLabel ?makerLabel ?countryLabel ?abv ?gtin WHERE {
  ?i wdt:P31 ?cls . ?cls wdt:P279* wd:Q154 .
  OPTIONAL { ?i wdt:P176 ?maker . } OPTIONAL { ?i wdt:P1716 ?maker . }
  OPTIONAL { ?i wdt:P495 ?country . }
  OPTIONAL { ?i wdt:P2665 ?abv . }
  OPTIONAL { ?i wdt:P3962 ?gtin . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul,fr,de,it,es,nl,pt,pl,cs,da,sv". }
}`;

async function wikidataRows() {
  const cached = CACHE && join(CACHE, 'wikidata-all.json');
  if (cached && existsSync(cached)) return JSON.parse(readFileSync(cached, 'utf8'));
  const res = await fetch(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(WD_QUERY)}`, { headers: { ...UA, Accept: 'application/sparql-results+json' } });
  if (!res.ok) throw new Error(`Wikidata ${res.status}`);
  const rows = (await res.json()).results.bindings.map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value])));
  if (cached) writeFileSync(cached, JSON.stringify(rows));
  return rows;
}

// ---------- Shared cleaning ----------
const normalize = (s) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’'`´]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();

/** "JACK DANIEL'S" becomes "Jack Daniel's"; mixed case is left alone. */
function tidyCase(s) {
  return s
    .split(' ')
    .map((w) => (w.length > 3 && w === w.toUpperCase() && /[A-Z]/.test(w) && !/\d/.test(w) ? w[0] + w.slice(1).toLowerCase() : w))
    .join(' ');
}

const ENTITY = { quot: '"', amp: '&', apos: "'", '#39': "'", lt: '<', gt: '>', nbsp: ' ' };
const decode = (s) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&deg;/g, '°')
    .replace(/&(quot|amp|apos|#39|lt|gt|nbsp);/g, (_, e) => ENTITY[e]);
/** Some shop listings put the price in the name ("Helles 500ml 2,19€"). Drinkpicks never shows prices: cut from there. */
const MONEY = /(\s|^)(\d+([.,]\d+)?\s?(€|eur\b|usd\b|\$)|[€$]\s?\d|\d+[.,]\d{2}\s?e\b).*$/i;
const noPrice = (s) => s.replace(MONEY, '').replace(/\s+\d+([.,]\d+)?\s?(ml|cl|l|liter|litre)\s*$/i, '');
const tidy = (s) => tidyCase(noPrice(decode(String(s ?? ''))).replace(/[’`´]/g, "'").replace(/^\s*\d+([.,]\d+)?\s*(cl|ml|l)\b\s*/i, '').replace(/\s+/g, ' ').replace(/^[^\p{L}\p{N}]+/u, '').replace(/[\s"*.,-]+$/g, '').trim());

/** Maker words that are not part of the name people say ("Brasserie", "Brewing Co."). */
const MAKER_NOISE = /\b(brewing|brewery|brewers|brouwerij|brasserie|brauerei|birrificio|cerveceria|cervejaria|browar|pivovar|bryggeri|distillery|distillers|distilling|winery|vineyards?|estates?|company|co|inc|ltd|llc|gmbh|s\.?a\.?|ag|plc|group|beer)\b\.?/gi;
function shortMaker(m) {
  const s = tidy(String(m ?? '').replace(MAKER_NOISE, ' ').replace(/\s+/g, ' '));
  if (!s || s.split(' ').length > 3 || /^Q\d+$/.test(s)) return null;
  return s;
}

/** Name with its maker in front, unless the name already says it. */
function withMaker(name, maker) {
  if (!maker) return name;
  const n = normalize(name);
  const first = normalize(maker).split(' ')[0];
  if (n.includes(normalize(maker)) || (first.length >= 4 && n.includes(first))) return name;
  // "Guiness" on "Guinness Draught": the name already starts with the maker, misspelled.
  if (first.length >= 4 && n.split(' ').some((w) => w.slice(0, 4) === first.slice(0, 4))) return name;
  return `${maker} ${name}`;
}

function sizeMl(q) {
  if (!q) return null;
  const m = String(q).toLowerCase().replace(',', '.').match(/([\d.]+)\s*(ml|cl|l|litre|liter)\b/);
  if (!m) return null;
  const n = parseFloat(m[1]);
  const ml = m[2] === 'ml' ? n : m[2] === 'cl' ? n * 10 : n * 1000;
  return Number.isFinite(ml) && ml >= 20 && ml <= 30000 ? Math.round(ml) : null;
}

// The app's kinds (src/data/catalog.ts ALL_CATEGORIES). Order matters: first match wins.
const KIND_RULES = [
  [/non-alcoholic|non alcoholic|alcohol-free|alcohol free|sans-alcool|alkoholfrei|low-alcohol.beer|0-0|zero-alcohol|\b0[.,]0\b/, 'Non-alcoholic'],
  [/tonic|ginger-beer|ginger-ale|cocktail-mixer|bitters|syrup|soda-water|club-soda/, 'Mixer'],
  [/cognac|armagnac|brand(y|ies)|calvados|pisco|grappa|eau-de-vie|fruit-brand/, 'Cognac'],
  [/whisk(e)?y|bourbon|scotch|\brye\b|single-malt/, 'Whiskey'],
  [/mezcal/, 'Mezcal'],
  [/tequila/, 'Tequila'],
  [/vodka/, 'Vodka'],
  [/\bgins?\b|genever/, 'Gin'],
  [/\brums?\b|cacha[cç]a|rhum/, 'Rum'],
  [/vermouth/, 'Vermouth'],
  [/champagne/, 'Champagne'],
  [/prosecco|sparkling|cava\b|cremant|crémant|spumante|sekt|franciacorta|lambrusco/, 'Sparkling'],
  [/hard-seltzer|seltzer/, 'Seltzer'],
  [/\bciders?\b|cidre|sidra|perry|poir[eé]/, 'Cider'],
  [/liqueur|amaro|aperitif|apéritif|digestif|schnapps|anise|pastis|ouzo|sambuca|limoncello|cream-liqueur|jagermeister|absinthe/, 'Liqueur'],
  [/\bwines?\b|vin\b|vino|wein|port-wine|sherry|madeira|marsala|sake|mead|rose-wine|red-wine|white-wine|bordeaux|bourgogne|burgundy|rioja|chianti|riesling|first growth|cru\b/, 'Wine'],
  [/beer|\bales?\b|lager|\bipa\b|india pale|pilsner|pils\b|stout|porter|bock|weiss|weizen|witbier|tripel|dubbel|quadrupel|saison|gose|sour|lambic|gueuze|kriek|radler|helles|kolsch|kölsch|barley wine|brown ale|amber/, 'Beer'],
  [/spirit|liquor|distilled|aquavit|akvavit|soju|baijiu|shochu|arak|raki/, 'Other'],
];
function kindOf(text) {
  const t = String(text).toLowerCase();
  for (const [re, k] of KIND_RULES) if (re.test(t)) return k;
  return null;
}

/** Open Food Facts photo id: "fr.6" from ".../front_fr.6.400.jpg". The app rebuilds the URL from the barcode. */
function photoId(url) {
  const m = String(url ?? '').match(/\/front_([a-z]{2,3})\.(\d+)\.\d+\.jpg$/);
  return m ? `${m[1]}.${m[2]}` : '';
}

const COUNTRY_ISO = {
  france: 'FR', germany: 'DE', italy: 'IT', 'united-states': 'US', spain: 'ES', belgium: 'BE', switzerland: 'CH', 'united-kingdom': 'GB', australia: 'AU',
  netherlands: 'NL', canada: 'CA', lithuania: 'LT', poland: 'PL', norway: 'NO', croatia: 'HR', mexico: 'MX', japan: 'JP', ireland: 'IE', portugal: 'PT',
  austria: 'AT', 'czech-republic': 'CZ', denmark: 'DK', sweden: 'SE', finland: 'FI', 'new-zealand': 'NZ', 'south-africa': 'ZA', argentina: 'AR', chile: 'CL',
  brazil: 'BR', romania: 'RO', hungary: 'HU', greece: 'GR', russia: 'RU', ukraine: 'UA', india: 'IN', china: 'CN', 'south-korea': 'KR', thailand: 'TH',
  serbia: 'RS', slovenia: 'SI', slovakia: 'SK', bulgaria: 'BG', estonia: 'EE', latvia: 'LV', luxembourg: 'LU', israel: 'IL', turkey: 'TR', colombia: 'CO',
  peru: 'PE', philippines: 'PH', vietnam: 'VN', singapore: 'SG', 'hong-kong': 'HK', taiwan: 'TW', morocco: 'MA', tunisia: 'TN', iceland: 'IS', cuba: 'CU',
  jamaica: 'JM', 'dominican-republic': 'DO', 'puerto-rico': 'PR', barbados: 'BB', guatemala: 'GT', venezuela: 'VE', scotland: 'GB',
};
const WD_COUNTRY = {
  'United States': 'US', 'United States of America': 'US', France: 'FR', Germany: 'DE', Italy: 'IT', Spain: 'ES', Belgium: 'BE', 'United Kingdom': 'GB',
  Scotland: 'GB', England: 'GB', Ireland: 'IE', Netherlands: 'NL', Mexico: 'MX', Japan: 'JP', Canada: 'CA', Australia: 'AU', 'Czech Republic': 'CZ',
  Czechia: 'CZ', Denmark: 'DK', Sweden: 'SE', Norway: 'NO', Poland: 'PL', Portugal: 'PT', Austria: 'AT', Russia: 'RU', Brazil: 'BR', Jamaica: 'JM',
};

// ---------- Build ----------
const t0 = Date.now();
/** key: normalized name. One row per bottle; barcodes of its sizes are merged. */
const byKey = new Map();
const stats = { off: 0, wikidata: 0, oregon: 0, offSkipped: 0, wdSkipped: 0 };

function add(src, e) {
  const name = tidy(e.name);
  if (name.length < 2 || name.length > 90 || !/[a-z]/i.test(name) || /[?\uFFFD]/.test(name) || /^\d+$/.test(normalize(name))) return false;
  const key = normalize(name);
  const prev = byKey.get(key);
  if (prev) {
    if (prev.kind === 'Other' && e.kind !== 'Other') prev.kind = e.kind;
    for (const c of e.codes ?? []) prev.codes.add(c);
    prev.size ??= e.size;
    prev.abv ??= e.abv;
    prev.photo ||= e.photo ?? '';
    prev.country ||= e.country ?? '';
    prev.brand ??= e.brand ?? null;
    prev.src.add(src);
    return true;
  }
  byKey.set(key, { name, brand: e.brand ?? null, kind: e.kind, size: e.size ?? null, abv: e.abv ?? null, codes: new Set(e.codes ?? []), photo: e.photo ?? '', country: e.country ?? '', src: new Set([src]) });
  return true;
}

const off = await offRows();
for (const r of off) {
  const cats = r.categories_tags ?? '';
  if (!/en:beverages/.test(cats)) {
    stats.offSkipped++;
    continue;
  }
  const raw = tidy(r.product_name ?? '');
  if (raw.length < 2) {
    stats.offSkipped++;
    continue;
  }
  const brand = shortMaker((r.brands ?? '').split(',')[0]);
  const kind = kindOf(`${cats} ${r.main_category ?? ''}`) ?? kindOf(raw) ?? 'Other';
  const code = /^\d{8,14}$/.test(r.code ?? '') ? r.code : null;
  const country = COUNTRY_ISO[((r.countries_tags ?? '').split(',')[0] ?? '').replace(/^en:/, '')] ?? '';
  const abv = r.alcohol_100g ? Math.round(parseFloat(r.alcohol_100g) * 10) / 10 : null;
  if (add('o', { name: withMaker(raw, brand), brand, kind, size: sizeMl(r.quantity), abv: abv && abv > 0 && abv < 96 ? abv : null, codes: code ? [code] : [], photo: photoId(r.image_url), country })) stats.off++;
  else stats.offSkipped++;
}

const wd = await wikidataRows();
const wdItems = new Map();
for (const r of wd) {
  const cur = wdItems.get(r.i) ?? { label: r.iLabel, classes: new Set(), maker: null, country: null, abv: null, gtins: new Set() };
  cur.classes.add(r.clsLabel ?? '');
  cur.maker ??= r.makerLabel ?? null;
  cur.country ??= r.countryLabel ?? null;
  cur.abv ??= r.abv ? parseFloat(r.abv) : null;
  if (r.gtin) cur.gtins.add(r.gtin);
  wdItems.set(r.i, cur);
}
for (const it of wdItems.values()) {
  const classes = [...it.classes].join(' ');
  // Cocktails are recipes, not bottles; a bare type ("beer") is not a product.
  if (/cocktail/i.test(classes) || /^Q\d+$/.test(it.label) || normalize(it.label) === normalize(classes)) {
    stats.wdSkipped++;
    continue;
  }
  const kind = kindOf(classes) ?? kindOf(it.label) ?? 'Other';
  const maker = shortMaker(it.maker);
  const label = tidy(it.label.replace(/\s*\([^)]*\)\s*$/, ''));
  const abv = it.abv && it.abv > 0 && it.abv < 96 ? Math.round((it.abv < 1 ? it.abv * 100 : it.abv) * 10) / 10 : null;
  if (add('w', { name: withMaker(label, maker), brand: maker, kind, abv, codes: [...it.gtins].filter((g) => /^\d{8,14}$/.test(g)), country: WD_COUNTRY[it.country] ?? '' })) stats.wikidata++;
  else stats.wdSkipped++;
}

const oregon = JSON.parse(readFileSync(join(ROOT, 'src', 'data', 'drink-library.json'), 'utf8')).items;
for (const r of oregon) if (add('l', { name: r.n, brand: r.b ?? null, kind: r.k, size: r.s ?? 750, abv: r.p ? r.p / 2 : null, country: '' })) stats.oregon++;

// ---------- Same bottle, said differently ----------
// "Tito's", "Tito's Vodka" and "Tito's Handmade Vodka" are one bottle (same words once filler and the kind
// are taken out, same kind). Keep the longest name, merge the rest. The app uses the same rule (sameBottleKey).
const FILLER = new Set(['the', 'handmade', 'original', 'brand', 'premium', 'vodka', 'gin', 'rum', 'tequila', 'whiskey', 'whisky', 'liqueur', 'wine', 'beer', 'cider', 'mezcal', 'cognac', 'brandy', 'champagne', 'seltzer']);
const core = (n) => normalize(n).split(' ').filter((w) => w && !FILLER.has(w)).join(' ');
const groups = new Map();
for (const [k, r] of byKey) {
  const c = `${core(r.name)}|${r.kind}`;
  if (!core(r.name)) continue;
  const g = groups.get(c);
  if (!g) groups.set(c, k);
  else {
    const keep = byKey.get(g);
    const [win, lose, loseKey] = r.name.length > keep.name.length ? [r, keep, g] : [keep, r, k];
    for (const x of lose.codes) win.codes.add(x);
    win.size ??= lose.size;
    win.abv ??= lose.abv;
    win.photo ||= lose.photo;
    win.country ||= lose.country;
    win.brand ??= lose.brand;
    for (const x of lose.src) win.src.add(x);
    byKey.delete(loseKey);
    if (win === r) groups.set(c, k);
    stats.merged = (stats.merged ?? 0) + 1;
  }
}

// ---------- Write ----------
// One line per bottle, tab separated:
// name, brand, kind, size ml, ABV %, barcodes (comma separated), photo id, country (ISO), sources (o, w, l),
// search key (name and maker, lower case, no accents or apostrophes: what people type)
const clean = (s) => String(s ?? '').replace(/[\t\n\r]/g, ' ');
const rows = [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name));
const searchKey = (r) => {
  const n = normalize(r.name);
  const b = r.brand ? normalize(r.brand).split(' ').filter((w) => w.length > 1 && !n.split(' ').includes(w)) : [];
  return [n, ...b].join(' ');
};
const lines = rows.map((r) => [clean(r.name), clean(r.brand ?? ''), r.kind, r.size ?? '', r.abv ?? '', [...r.codes].join(','), r.photo, r.country, [...r.src].sort().join(''), searchKey(r)].join('\t'));
mkdirSync(dirname(OUT), { recursive: true });
const header = `#Drinkpicks world drinks ${new Date().toISOString().slice(0, 10)}. Open Food Facts (ODbL, photos CC BY-SA), Wikidata (CC0), Oregon Liquor & Cannabis Commission (public record).`;
writeFileSync(OUT, `${header}\n${lines.join('\n')}\n`);

const kinds = new Map();
for (const r of rows) kinds.set(r.kind, (kinds.get(r.kind) ?? 0) + 1);
const countries = new Set(rows.map((r) => r.country).filter(Boolean));
const coded = rows.filter((r) => r.codes.size).length;
const codes = rows.reduce((n, r) => n + r.codes.size, 0);
console.log(`${rows.length} drinks written to assets/data/drinks.tsv in ${Math.round((Date.now() - t0) / 1000)} s`);
console.log(`Open Food Facts rows used ${stats.off} (skipped ${stats.offSkipped}); Wikidata items ${stats.wikidata} (skipped ${stats.wdSkipped}); Oregon ${stats.oregon}; near-duplicates merged ${stats.merged ?? 0}`);
console.log(`${coded} drinks with ${codes} barcodes; ${rows.filter((r) => r.photo).length} with a photo; ${countries.size} countries tagged`);
console.log([...kinds].sort((a, b) => b[1] - a[1]).map((k) => k.join(' ')).join(', '));
