#!/usr/bin/env node
// Builds src/data/drink-library.json: the bottle names people can pick while they type, and the list the
// photo scan matches label words against. Works offline once built into the app.
//
// Source: OLCC Monthly Pricing, Oregon Liquor & Cannabis Commission, on data.oregon.gov (Oregon open data,
// a public government record). It lists every spirit sold in Oregon, about 11,000 items.
// We keep only facts: the product name, its kind, proof and bottle size. Prices are dropped
// (Drinkpicks never shows alcohol prices).
//
// Run it again when you want newer bottles:  node tools/build-drink-library.mjs
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'drink-library.json');
const URL_ = 'https://data.oregon.gov/resource/vmf2-f83h.json?$select=description,category,size,proof,containertype&$limit=50000';

const KIND = {
  'DOMESTIC WHISKEY': 'Whiskey', WHISKEY: 'Whiskey', SCOTCH: 'Whiskey', CANADIAN: 'Whiskey', IRISH: 'Whiskey', 'OTHER IMPORTED WHISKY': 'Whiskey',
  VODKA: 'Vodka', 'NEUTRAL GRAIN SPIRIT': 'Vodka', TEQUILA: 'Tequila', MEZCAL: 'Mezcal', RUM: 'Rum', CACHACA: 'Rum', GIN: 'Gin',
  CORDIALS: 'Liqueur', 'BRANDY / COGNAC': 'Cognac', COCKTAILS: 'Other',
};

// Words kept in capitals, and small words kept lower case, when we turn "JACK DANIELS OLD NO 7" into "Jack Daniels Old No 7".
const UPPER = new Set(['VS', 'VSOP', 'XO', 'XXO', 'IPA', 'USA', 'II', 'III', 'IV', 'NV', 'RTD', 'BIB', 'OGD', 'J&B', 'B&B', 'DOM', 'KY', 'TX', 'NY', 'PX']);
const LOWER = new Set(['and', 'of', 'the', 'de', 'del', 'la', 'le', 'y', 'w', 'with', 'in', 'on']);

/** Pack and gift wording that names a box, not the bottle. */
const PACKAGING = [
  /\b(W\/|WITH)\s*.*$/,
  /\bGIFT( SET| PACK| BOX)?\b.*$/,
  /\b(VAP|VAP\.|HOLIDAY|LTD ED(ITION)?|LIMITED EDITION|COMBO|SAMPLER|MINIS?|TRAVELER|PET|CANS?|\d+\s*-?\s*(PK|PACK|CANS?)|\d+PK|\d+-\d+PK|SHAKER|DECANTER|TIN|TUBE)\b.*$/,
  /\(.*?\)/g,
  /\(.*$/,
  /\b\d+(\.\d+)?\s*(ML|L|LTR|LITER|OZ)\b/g,
];

// Shorthand in the state list, written out so people find what they type.
const SHORT = [
  [/\bTENN?\.?(?=\s|$)/g, 'TENNESSEE'], [/\bTN\b/g, 'TENNESSEE'], [/\bBLK\b/g, 'BLACK'], [/\bS\/B\b/g, 'SINGLE BARREL'], [/\bSGL\b/g, 'SINGLE'],
  [/\bBRL\b/g, 'BARREL'], [/\bRSV\b|\bRES\b/g, 'RESERVE'], [/\bBBN\b/g, 'BOURBON'], [/\bWHSKY?\b|\bWHSK\b/g, 'WHISKEY'],
  [/\bVDK\b/g, 'VODKA'], [/\bTEQ\b/g, 'TEQUILA'], [/\bREPO\b/g, 'REPOSADO'], [/\bBLNCO\b/g, 'BLANCO'], [/\bCRM\b/g, 'CREAM'],
  [/\bLIQ\b/g, 'LIQUEUR'], [/\bMLT\b/g, 'MALT'], [/\bSTR\b/g, 'STRAIGHT'], [/\bFLAV\b/g, 'FLAVORED'], [/\bSPCD\b/g, 'SPICED'],
  [/\bYRS?\b|\bYO\b/g, 'YEAR'], [/(\d+)\s?YR\b/g, '$1 YEAR'], [/(\d+)\s?YO\b/g, '$1 YEAR'], [/\bSR\b/g, 'SENIOR'],
];

function cleanName(raw) {
  let s = raw.toUpperCase().replace(/\s+/g, ' ').trim();
  for (const re of PACKAGING) s = s.replace(re, ' ');
  for (const [re, to] of SHORT) s = s.replace(re, to);
  s = s.replace(/\s\d+\s*-\s*PK\b.*$/, ' ');
  s = s.replace(/[#]/g, 'No. ').replace(/\s+/g, ' ').replace(/[\s,&-]+$/, '').trim();
  if (s.length < 2) return null;
  return s
    .split(' ')
    .map((w, i) => {
      if (UPPER.has(w)) return w;
      const lower = w.toLowerCase();
      if (i > 0 && LOWER.has(lower)) return lower;
      if (/^\d/.test(w)) return lower;
      // "D'USSE" -> "D'Usse", "MCCALLAN" stays "Mccallan" (close enough to search).
      return lower.replace(/(^|[^a-z'])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/'([A-Z])(?=[a-z]{2})/g, (m, c) => `'${c.toLowerCase()}`);
    })
    .join(' ')
    .replace(/\bNo\. ?/g, 'No. ')
    .trim();
}

function sizeMl(size) {
  const s = String(size || '').toUpperCase().trim();
  if (s === 'LITER') return 1000;
  const m = s.match(/([\d.]+)\s*(ML|L)\b/);
  if (!m) return null;
  const n = parseFloat(m[1]);
  return Math.round(m[2] === 'L' ? n * 1000 : n) || null;
}

/** The brand is the shortest start of the name (1 to 3 words) that several products share. */
function brandsFor(names) {
  const counts = new Map();
  for (const n of names) {
    const w = n.split(' ');
    for (let k = 1; k <= Math.min(3, w.length - 1); k++) {
      const p = w.slice(0, k).join(' ');
      counts.set(p, (counts.get(p) ?? 0) + 1);
    }
  }
  return (name) => {
    const w = name.split(' ');
    // Prefer two words ("Jack Daniels") when they are shared, then one long word ("Smirnoff").
    for (const k of [2, 3, 1]) {
      if (w.length < k) continue;
      const p = w.slice(0, k).join(' ');
      if ((counts.get(p) ?? 0) >= 3 && (k > 1 || p.length >= 5)) return p;
    }
    return null;
  };
}

const res = await fetch(URL_, { headers: { 'User-Agent': 'Drinkpicks/1.0 (https://github.com/Fruglen/drinkpicks)' } });
if (!res.ok) throw new Error(`OLCC ${res.status}`);
const rows = await res.json();

const byName = new Map();
for (const r of rows) {
  const kind = KIND[String(r.category ?? '').trim()];
  if (!kind) continue;
  if (/multi-pack|can/i.test(r.containertype ?? '') && kind !== 'Other') continue;
  const name = cleanName(r.description ?? '');
  if (!name) continue;
  const ml = sizeMl(r.size);
  const prev = byName.get(name);
  // Keep the 750 ml size when there is one; that's what most people have at home.
  if (!prev || (ml === 750 && prev.s !== 750)) byName.set(name, { n: name, k: kind, s: ml, p: r.proof ? Math.round(parseFloat(r.proof)) || null : null });
}

// "Jack Daniels Black" and "Jack Daniel's Black" are one bottle: keep the spelling with the apostrophe.
const key = (n) => n.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const spelled = new Map();
for (const v of byName.values()) {
  const words = v.n.split(' ');
  for (let k = 1; k <= Math.min(3, words.length); k++) {
    const pre = words.slice(0, k).join(' ');
    if (/'/.test(pre)) spelled.set(key(pre), pre);
  }
}
const merged = new Map();
for (const v of byName.values()) {
  const words = v.n.split(' ');
  for (let k = Math.min(3, words.length); k >= 1; k--) {
    const better = spelled.get(key(words.slice(0, k).join(' ')));
    if (better) {
      v.n = [better, ...words.slice(k)].join(' ');
      break;
    }
  }
  const prev = merged.get(key(v.n));
  if (!prev || (v.s === 750 && prev.s !== 750)) merged.set(key(v.n), v);
}
const items = [...merged.values()].sort((a, b) => a.n.localeCompare(b.n));
const brandOf = brandsFor(items.map((i) => i.n));
for (const i of items) {
  const b = brandOf(i.n);
  if (b) i.b = b;
  if (i.s === 750) delete i.s;
  if (!i.p) delete i.p;
}

const out = {
  source: 'OLCC Monthly Pricing, Oregon Liquor & Cannabis Commission (data.oregon.gov). Names, kinds, sizes and proof only.',
  built: new Date().toISOString().slice(0, 10),
  items,
};
writeFileSync(OUT, JSON.stringify(out));
console.log(`${items.length} bottles written to src/data/drink-library.json (${rows.length} rows read)`);
