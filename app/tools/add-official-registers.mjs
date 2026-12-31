#!/usr/bin/env node
// Adds the drinks that US states have approved for sale, including imports from Europe and the rest of the
// world, to the world drinks library. Run it after build-world-drinks.mjs; running it again replaces what it added.
//
// Free public records, no keys:
// - Connecticut Department of Consumer Protection, Liquor Brands (data.ct.gov u6ds-fzyp, public domain): brands registered now.
// - Texas Alcoholic Beverage Commission, Approved Product Labels (data.texas.gov 2cjh-3vae): labels approved 2005 to 2021.
// - Montgomery County, Maryland, store inventory (data.montgomerycountymd.gov ib5t-5ncy, public domain).
// We keep names, kinds, sizes and strength. Prices in the Maryland list are never read.
//
// Writes:
// - assets/data/drinks.tsv: gains the spirits, liqueurs and other bottles people keep in a home bar (works offline).
// - tools/data/drinks-online.tsv.gz: the wines, beers and the rest. Too many to hold in a phone's memory, so
//   upload-drink-library.mjs loads them into the server table and the app searches them there.
//
// Run:   node tools/add-official-registers.mjs
// Cache: DRINKS_CACHE=/some/dir reuses ct.json, tx.json and md.json from an earlier run.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'assets', 'data', 'drinks.tsv');
const ONLINE = join(ROOT, 'tools', 'data', 'drinks-online.tsv.gz');
const CACHE = process.env.DRINKS_CACHE ?? null;
/** Marks rows from these registers in the "sources" column. */
const SRC = 'r';

async function rows(name, host, id, select) {
  const cached = CACHE && join(CACHE, `${name}.json`);
  if (cached && existsSync(cached)) return JSON.parse(readFileSync(cached, 'utf8'));
  const base = `https://${host}/resource/${id}.json`;
  const get = async (params) => {
    for (let attempt = 1; ; attempt++) {
      try {
        const r = await fetch(`${base}?${new URLSearchParams(params)}`, { headers: { 'User-Agent': 'Drinkpicks/1.0' }, signal: AbortSignal.timeout(90000) });
        if (!r.ok) throw new Error(`${host} ${r.status}`);
        return await r.json();
      } catch (e) {
        if (attempt >= 3) throw e;
      }
    }
  };
  const [{ count }] = await get({ $select: 'count(*)' });
  const PAGE = 50000;
  const pages = await Promise.all(
    Array.from({ length: Math.ceil(Number(count) / PAGE) }, (_, i) => get({ $select: select, $order: ':id', $limit: PAGE, $offset: i * PAGE })),
  );
  const all = pages.flat();
  if (cached) writeFileSync(cached, JSON.stringify(all));
  return all;
}

const normalize = (s) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’'`´]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
// The app's rule for "same bottle, said differently" (sameBottleKey in src/lib/world-drinks.ts).
const FILLER = new Set(['the', 'handmade', 'original', 'brand', 'premium', 'vodka', 'gin', 'rum', 'tequila', 'whiskey', 'whisky', 'liqueur', 'wine', 'beer', 'cider', 'mezcal', 'cognac', 'brandy', 'champagne', 'seltzer']);
const bottleKey = (n) => {
  const words = normalize(n).split(' ').filter(Boolean);
  const core = words.filter((w) => !FILLER.has(w));
  return (core.length ? core : words).join('');
};

// ---------- Names ----------
const UPPER = new Set(['IPA', 'DIPA', 'TIPA', 'NEIPA', 'DDH', 'ESB', 'VS', 'VSOP', 'XO', 'XXO', 'XR', 'DOC', 'DOCG', 'AOC', 'AOP', 'IGT', 'IGP', 'AVA', 'DO', 'NV', 'BBQ', 'USA', 'US', 'NY', 'II', 'III', 'IV', 'VI', 'VII', 'VIII', 'IX', 'GSM', 'PX', 'LBV', 'BIB', 'JP', 'JJ', 'MGP', 'ABV', 'CBD', 'NA']);
const LOWER = new Set(['de', 'del', 'della', 'delle', 'dei', 'di', 'da', 'du', 'des', 'la', 'le', 'les', 'el', 'los', 'las', 'y', 'e', 'et', 'and', 'of', 'the', 'von', 'van', 'der', 'den', 'do', 'dos', 'in', 'on', 'with', 'a', 'au', 'aux', 'en', 'sur']);
function titleCase(s) {
  return s
    .split(' ')
    .map((w, i) => {
      const letters = w.replace(/[^\p{L}]/gu, '');
      if (w !== w.toUpperCase() || !letters) return w;
      if (i > 0 && LOWER.has(w.toLowerCase())) return w.toLowerCase();
      if (UPPER.has(w.replace(/[^\p{L}]/gu, '')) || /^([A-Z]\.)+[A-Z]?\.?$/.test(w)) return w;
      // "O'BRIEN" and "SAINT-AUBIN" keep their inner capitals; "TITO'S" and "1ER" do not gain any.
      return w.toLowerCase().replace(/(^|[-/(.]|\b[od]')(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
    })
    .join(' ');
}
const ENTITY = { '&amp;': '&', '&quot;': '"', '&apos;': "'", '&#39;': "'", '&lt;': '<', '&gt;': '>' };
/** Paperwork, not part of the name: "(REVISION)", "(ADD SIZE", "(USE-UP EXPIRES 7-15-10)". */
const NOTE = /[([]\s*(rev|add\b|use|exp|gluten|gf\b|keg|sample|direct|mwd|my wines|artistic|label|new\b|ttb|size|change|update|\d+\s*\)?$).*$/i;
const SIZE = /[-–,(]*\s*\b\d+(\.\d+)?\s?(ml|l|lt|ltr|liter|litre|cl|oz|gal|pk|pack)\b.*$/i;
const NOT_A_DRINK = /\b(variety|sampler|gift|combo|assorted|tasting (set|kit)|advent|glass(es)?|mug|t-?shirt|case of|with glass|vap|flask)\b|\bw\/|\bl\.?l\.?c\b|\binc\b/i;

function cleanName(raw) {
  let s = String(raw ?? '').replace(/&(amp|quot|apos|#39|lt|gt);/g, (e) => ENTITY[e]).replace(/[’`´]/g, "'").replace(/\s+/g, ' ').trim();
  s = s.replace(NOTE, '').replace(/\b(use[- ]?up|ttb exp|n\/a)\b.*$/i, '').replace(/\bsample\b/gi, '').replace(SIZE, '');
  // Strength and register numbers: "40.00%", "80pf", "LBD.0049480", "(VERSION 3)".
  s = s.replace(/[-,(]*\s*\b\d+(\.\d+)?\s?(%|pf\b|proof\b|abv\b).*$/i, '').replace(/\blbd\.?\s?\d+.*$/i, '').replace(/\(version \d+\)/i, '');
  // An opened bracket that was never closed is a cut-off name.
  if ((s.match(/\(/g) ?? []).length > (s.match(/\)/g) ?? []).length) s = s.replace(/\([^)]*$/, '');
  s = s.replace(/\s+/g, ' ').replace(/^[^\p{L}\p{N}]+/u, '').replace(/[\s"*,;:/(–-]+$/u, '').trim();
  return titleCase(s);
}
/** A wine's vintage is not a different bottle. Old years in spirit names ("1942", "1738") stay. */
const noVintage = (s) => s.replace(/\b(19[89]\d|20[0-3]\d)\b/g, '').replace(/\s+/g, ' ').replace(/[\s,-]+$/, '').trim();

// ---------- Kinds (src/data/catalog.ts ALL_CATEGORIES) ----------
const SPIRITS = [
  [/\b(bitters|tonic water|ginger beer|syrup|mixer)\b/, 'Mixer'],
  [/\b(liqueurs?|cream|schnapps|amaro|aperitivo|sambuca|limoncello|triple sec|curacao|creme de|amaretto|pastis|absinthe|cordial|ouzo|anisette|rock and rye|fernet)\b/, 'Liqueur'],
  [/\b(cognac|armagnac|brandy|calvados|pisco|grappa|eau de vie|slivovitz|applejack)\b/, 'Cognac'],
  [/\b(whisk(e)?ys?|bourbon|scotch|rye|single malt|islay|speyside)\b/, 'Whiskey'],
  [/\b(mezcal|sotol|raicilla|bacanora)\b/, 'Mezcal'],
  [/\b(tequila|reposado|extra anejo|cristalino)\b/, 'Tequila'],
  [/\bvodka\b/, 'Vodka'],
  [/\b(gin|genever)\b/, 'Gin'],
  [/\b(rum|rhum|ron|cachaca)\b/, 'Rum'],
  [/\bvermouth\b/, 'Vermouth'],
  [/\b(soju|baijiu|shochu|arak|raki|aquavit|akvavit|moonshine|grain alcohol)\b/, 'Other'],
];
const BEER = [
  [/\b(non alcoholic|alcohol free|0 0)\b/, 'Non-alcoholic'],
  [/\bseltzers?\b/, 'Seltzer'],
  [/\b(ciders?|cidre|sidra|perry)\b/, 'Cider'],
];
const BEER_WORDS = /\b(beer|ales?|lager|ipa|dipa|neipa|pils|pilsner|stout|porter|hefeweizen|weizen|witbier|saison|gose|kolsch|helles|dunkel|doppelbock|tripel|dubbel|lambic|gueuze|barleywine|brewing|brewery)\b/;
const BUBBLES = /\b(prosecco|sparkling|cava|cremant|spumante|sekt|franciacorta|lambrusco|asti|frizzante|brut|pet nat|petillant)\b/;
const WINE_WORDS =
  /\b(wine|vino|vin|vineyards?|winery|cellars?|chateau|domaine|bodegas?|tenuta|cantina|weingut|quinta|estate|chardonnay|cabernet|merlot|pinot|sauvignon|riesling|syrah|shiraz|zinfandel|malbec|grenache|garnacha|tempranillo|sangiovese|nebbiolo|barbera|moscato|muscat|viognier|gewurztraminer|gruner|chenin|semillon|albarino|vermentino|verdejo|carmenere|mourvedre|petite sirah|petit verdot|barolo|barbaresco|chianti|brunello|montepulciano|valpolicella|amarone|soave|rioja|ribera|bordeaux|bourgogne|burgundy|beaujolais|chablis|sancerre|meursault|pommard|volnay|gevrey|chambertin|nuits|beaune|cotes?|cru|rhone|chateauneuf|saint emilion|st emilion|pomerol|margaux|pauillac|medoc|graves|sauternes|alsace|loire|napa|sonoma|willamette|russian river|paso robles|port|porto|sherry|madeira|marsala|sake|junmai|daiginjo|ginjo|nigori|mead|sangria|rose|rosso|bianco|blanc|rouge|red|white|meritage|cuvee|toscana|igt|doc|docg)\b/;

/** `group` is what the register says: spirits, beer, wine, or null when it does not. */
function kindOf(name, group) {
  const n = ` ${normalize(name)} `;
  const from = (rules) => rules.find(([re]) => re.test(n))?.[1] ?? null;
  if (group === 'beer') return from(BEER) ?? 'Beer';
  if (group === 'wine') {
    if (/\bvermouth\b/.test(n)) return 'Vermouth';
    if (/\bcider\b/.test(n)) return 'Cider';
    if (/\bchampagne\b/.test(n)) return 'Champagne';
    return BUBBLES.test(n) ? 'Sparkling' : 'Wine';
  }
  // "Bourbon barrel aged red blend" is a wine, "Port cask finish bourbon" a whiskey.
  if (group === 'spirits') return from(SPIRITS) ?? (/\b(anejo|blanco|agave)\b/.test(n) ? 'Tequila' : 'Other');
  if (/\bbarrel aged\b/.test(n) && WINE_WORDS.test(n)) return 'Wine';
  const spirit = from(SPIRITS);
  if (spirit) return spirit;
  if (/\bchampagne\b/.test(n)) return 'Champagne';
  if (BUBBLES.test(n)) return 'Sparkling';
  const beer = from(BEER);
  if (beer) return beer;
  if (WINE_WORDS.test(n)) return 'Wine';
  if (BEER_WORDS.test(n)) return 'Beer';
  return null;
}

// ---------- Build ----------
const t0 = Date.now();
const [ct, tx, md] = await Promise.all([
  rows('ct', 'data.ct.gov', 'u6ds-fzyp', 'brand_name,out_of_state_shipper,supervisor_credential'),
  rows('tx', 'data.texas.gov', '2cjh-3vae', 'brand_name,type,alcohol_content_by_volume'),
  rows('md', 'data.montgomerycountymd.gov', 'ib5t-5ncy', 'description,category,size'),
]);

const lines = readFileSync(OUT, 'utf8').split('\n').filter(Boolean);
const header = lines[0].replace(/, and US state label registers.*$/, '').replace(/\.$/, '');
const kept = lines.slice(1).filter((l) => l.split('\t')[8] !== SRC);
const have = new Set(kept.map((l) => bottleKey(l.split('\t')[0])));
const found = new Map();
const stats = { ct: 0, tx: 0, md: 0, cut: 0, unclear: 0 };

function add(src, raw, group, { abv = null, size = null } = {}) {
  let name = cleanName(raw);
  // No prices, ever: a name with money in it is left out.
  if (NOT_A_DRINK.test(name) || /[$€£]|\b(usd|eur)\b/i.test(name)) return;
  const kind = kindOf(name, group);
  if (['Wine', 'Sparkling', 'Champagne'].includes(kind)) name = noVintage(name);
  const norm = normalize(name);
  if (norm.length < 4 || name.length > 90 || !/[a-z]{3}/.test(norm)) return;
  const key = bottleKey(name);
  if (!key || have.has(key)) return;
  const prev = found.get(key);
  if (prev) {
    if (!prev.kind || (prev.kind === 'Other' && kind)) prev.kind = kind;
    prev.abv ??= abv;
    prev.size ??= size;
    return;
  }
  found.set(key, { name, kind, abv, size, src });
}

const CT_BREWER = /\b(brew\w*|beers?|ales?|cider\w*)\b/i;
const CT_WINERY = /\b(wines?|winery|vineyards?|cellars?|vintners?|vino|sake)\b/i;
const CT_DISTILLER = /\b(distill\w*|spirits?)\b/i;
for (const r of ct) {
  const shipper = r.out_of_state_shipper ?? '';
  // LSB is a beer shipper's licence. Wine and spirits share the other one, so the name has to say which.
  const beer = /^LSB/.test(r.supervisor_credential ?? '') || CT_BREWER.test(shipper);
  const named = beer ? null : kindOf(r.brand_name ?? '', null);
  const group = beer ? 'beer' : named ? null : CT_DISTILLER.test(shipper) && !CT_WINERY.test(shipper) ? 'spirits' : CT_WINERY.test(shipper) && !CT_DISTILLER.test(shipper) ? 'wine' : null;
  add('ct', r.brand_name, group);
}
const TX_GROUP = { WINE: 'wine', SPIRITS: 'spirits', 'MALT BEVERAGE': 'beer' };
for (const r of tx) {
  const raw = r.brand_name ?? '';
  // Texas cuts long names at 40 letters. Without a bracketed note at the end, that is half a name.
  if (raw.length >= 40 && !NOTE.test(raw)) {
    stats.cut++;
    continue;
  }
  const abv = Math.round(parseFloat(r.alcohol_content_by_volume) * 10) / 10;
  add('tx', raw, TX_GROUP[r.type] ?? null, { abv: abv > 0 && abv < 96 ? abv : null });
}
const MD_KIND = (c) =>
  /WINE|RED|WHITE|BLUSH|SPARKLING|CHAMPAGNE|ARGENTINA|SPANISH|CHILE|AUSTRALIA/.test(c) ? 'wine' : /BEER|MALT|CIDER|SELTZER/.test(c) ? 'beer' : /WHISK|SCOTCH|VODKA|GIN|RUM|TEQUILA|BRANDY|COGNAC|CORDIAL|MEZCAL|SPIRIT|MALT/.test(c) ? 'spirits' : null;
for (const r of md) {
  const raw = r.description ?? '';
  // "P/GRIG" and "S/BLC" are shelf-tag shorthand, not names.
  if (/[A-Z]\/[A-Z]/i.test(raw)) continue;
  const m = String(r.size ?? '').match(/^([\d.]+)\s*(ML|L)$/i);
  const size = m ? Math.round(parseFloat(m[1]) * (m[2].toUpperCase() === 'L' ? 1000 : 1)) : null;
  add('md', raw, MD_KIND(`${r.category ?? ''}`.toUpperCase()), { size: size >= 20 && size <= 30000 ? size : null });
}

// ---------- Kinds from the brand ----------
// "Crown Royal Noble Collection" does not say whiskey, but nearly every other Crown Royal does.
const SPIRIT_KINDS = new Set(['Whiskey', 'Vodka', 'Gin', 'Rum', 'Tequila', 'Mezcal', 'Cognac', 'Liqueur']);
const brandKinds = new Map();
const brandOf = (n) => normalize(n).split(' ').slice(0, 2).join(' ');
/** One long word is a brand too: "Glendronach Aged 12 Years". */
const firstWord = (n) => {
  const w = normalize(n).split(' ')[0];
  return w.length >= 6 ? `${w}*` : null;
};
const vote = (name, kind) => {
  if (!kind || kind === 'Other') return;
  for (const b of [brandOf(name), firstWord(name)]) {
    if (!b) continue;
    const m = brandKinds.get(b) ?? new Map();
    m.set(kind, (m.get(kind) ?? 0) + 1);
    brandKinds.set(b, m);
  }
};
const winner = (b) => {
  const votes = [...(brandKinds.get(b) ?? [])].sort((x, y) => y[1] - x[1]);
  const total = votes.reduce((n, v) => n + v[1], 0);
  return total >= 3 && votes[0][1] / total >= 0.7 ? votes[0][0] : null;
};
for (const l of kept) vote(l.split('\t')[0], l.split('\t')[2]);
for (const r of found.values()) vote(r.name, r.kind);
for (const r of found.values()) {
  if (r.kind && r.kind !== 'Other') continue;
  if (/\b(soju|baijiu|shochu|cocktail|margarita|daiquiri|shots?|rtd)\b/.test(normalize(r.name))) continue;
  const kind = winner(brandOf(r.name)) ?? winner(firstWord(r.name));
  if (!kind) continue;
  // The register said "spirits": a wine or beer brand cannot settle it.
  if (r.kind === 'Other' && !SPIRIT_KINDS.has(kind)) continue;
  r.kind = kind;
  stats.byBrand = (stats.byBrand ?? 0) + 1;
}

const clean = (s) => String(s ?? '').replace(/[\t\n\r]/g, ' ');
/** Same columns as build-world-drinks.mjs. */
const line = (r) => [clean(r.name), '', r.kind, r.size ?? '', r.abv ?? '', '', '', '', SRC, normalize(r.name)].join('\t');
const OFFLINE = new Set(['Whiskey', 'Vodka', 'Gin', 'Rum', 'Tequila', 'Mezcal', 'Cognac', 'Liqueur', 'Vermouth', 'Champagne', 'Mixer']);
const phone = [];
const online = [];
for (const r of found.values()) {
  if (!r.kind) {
    r.kind = 'Other';
    stats.unclear++;
  }
  stats[r.src]++;
  (OFFLINE.has(r.kind) ? phone : online).push(line(r));
}
const byName = (a, b) => a.split('\t')[0].localeCompare(b.split('\t')[0]);
writeFileSync(OUT, `${header}, and US state label registers (Connecticut, Texas and Montgomery County, Maryland; public records).\n${[...kept, ...phone].sort(byName).join('\n')}\n`);
mkdirSync(dirname(ONLINE), { recursive: true });
writeFileSync(ONLINE, gzipSync(`${online.sort(byName).join('\n')}\n`, { level: 9 }));

const count = (list) => {
  const m = new Map();
  for (const l of list) m.set(l.split('\t')[2], (m.get(l.split('\t')[2]) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]).map((k) => k.join(' ')).join(', ');
};
console.log(`Done in ${Math.round((Date.now() - t0) / 1000)} s. New drinks: Connecticut ${stats.ct}, Texas ${stats.tx}, Maryland ${stats.md}. Skipped ${stats.cut} cut-off names; ${stats.byBrand ?? 0} kinds taken from the brand; ${stats.unclear} of unclear kind.`);
console.log(`In the app: ${kept.length} + ${phone.length} = ${kept.length + phone.length} (${count(phone)})`);
console.log(`Online only: ${online.length} (${count(online)})`);
