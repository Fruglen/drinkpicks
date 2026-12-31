// Loads the drinks library (assets/data/drinks.tsv and the online-only tools/data/drinks-online.tsv.gz) into the server table public.drink_library,
// and adds every barcode to public.barcode_product so scans find it on the server too.
// Run from app/:  node tools/upload-drink-library.mjs
// Uses the Supabase CLI sign-in on this Mac (keychain) through the Management API. Prints no keys.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { Buffer } from 'node:buffer';
import { gunzipSync } from 'node:zlib';

const root = decodeURIComponent(new URL('../../', import.meta.url).pathname);
const ref = fs.readFileSync(`${root}supabase/.temp/project-ref`, 'utf8').trim();
let token = process.env.SUPABASE_ACCESS_TOKEN;
if (!token) {
  token = execFileSync('security', ['find-generic-password', '-s', 'Supabase CLI', '-w']).toString().trim();
  if (token.startsWith('go-keyring-base64:')) token = Buffer.from(token.slice(18), 'base64').toString();
}

async function sql(query) {
  for (let attempt = 1; ; attempt++) {
    const r = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
    });
    if (r.ok) return r.json();
    const text = (await r.text()).slice(0, 300);
    // The API limits how many calls it takes per minute. Wait for the next minute, then carry on.
    if (r.status === 429 && attempt <= 8) {
      await new Promise((res) => setTimeout(res, 30_000));
      continue;
    }
    if (attempt >= 4 || r.status < 500) throw new Error(`SQL failed (${r.status}): ${text}`);
    await new Promise((res) => setTimeout(res, 1500 * attempt));
  }
}

const q = (v) => (v === null || v === undefined || v === '' ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
const num = (v, lo, hi) => {
  const n = Number(v);
  return v !== '' && Number.isFinite(n) && n >= lo && n <= hi ? String(n) : 'null';
};
const norm = (s) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();

const rows = [];
const seen = new Set();
const files = [fs.readFileSync(`${root}app/assets/data/drinks.tsv`, 'utf8'), gunzipSync(fs.readFileSync(`${root}app/tools/data/drinks-online.tsv.gz`)).toString('utf8')];
for (const line of files.flatMap((t) => t.split('\n'))) {
  if (!line || line.startsWith('#')) continue;
  const f = line.split('\t');
  if (f.length < 10 || !f[0]) continue;
  const key = (f[9] || norm(f[0])).slice(0, 240);
  const size = num(f[3], 1, 100000);
  const k = `${key}|${size}`;
  if (seen.has(k) || !key) continue;
  seen.add(k);
  const codes = (f[5] ? f[5].split(',') : []).filter((c) => /^[0-9]{6,14}$/.test(c)).slice(0, 40);
  rows.push({ name: f[0].slice(0, 200), brand: f[1]?.slice(0, 120) || null, category: (f[2] || 'Other').slice(0, 40), size, abv: num(f[4], 0, 100), codes, photo: /^[a-z]{2,3}\.[0-9]+$/.test(f[6]) ? f[6] : null, country: f[7]?.slice(0, 8) || null, key });
}
console.log(`drinks to load: ${rows.length}`);

// New rows go in first and the old ones are removed at the end, so search never finds an empty table.
const [{ started }] = await sql('select now()::text as started;');
const BATCH = 1200;
for (let i = 0; i < rows.length; i += BATCH) {
  const part = rows.slice(i, i + BATCH);
  const values = part
    .map((r) => `(${q(r.name)},${q(r.brand)},${q(r.category)},${r.size},${r.abv},${r.codes.length ? `array[${r.codes.map(q).join(',')}]` : "'{}'"}::text[],${q(r.photo)},${q(r.country)},${q(r.key)})`)
    .join(',\n');
  await sql(`insert into public.drink_library (name, brand, category, size_ml, abv, barcodes, photo, country, search_key) values ${values} on conflict (search_key, size_ml) do update set name = excluded.name, brand = excluded.brand, category = excluded.category, abv = excluded.abv, barcodes = excluded.barcodes, photo = excluded.photo, country = excluded.country, updated_at = now();`);
  // Barcodes the server did not know yet. Never overwrites a row the server already has.
  const bc = [];
  for (const r of part) for (const c of r.codes) bc.push(`(${q(c)},${q(r.name)},${q(r.brand)},${q(r.category)},${r.size})`);
  if (bc.length) await sql(`insert into public.barcode_product (barcode, name, brand, category, size_ml) values ${bc.join(',')} on conflict (barcode) do nothing;`);
  await new Promise((res) => setTimeout(res, 500)); // stay under the limit
  process.stdout.write(`\r${Math.min(i + BATCH, rows.length)} / ${rows.length}`);
}
await sql(`delete from public.drink_library where updated_at < ${q(started)}::timestamptz;`);
await sql('analyze public.drink_library;');
const [c] = await sql('select (select count(*) from public.drink_library) as drinks, (select count(*) from public.barcode_product) as barcodes, pg_size_pretty(pg_database_size(current_database())) as db_size;');
console.log(`\nserver now has ${c.drinks} drinks, ${c.barcodes} barcodes, database ${c.db_size}`);
