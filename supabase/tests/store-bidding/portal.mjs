// Browser test for the store portal (stores/), against a LOCAL Supabase stack only.
// Same setup as e2e.mjs (stack, TABC stand-in, functions serve), plus:
//   - Playwright and a Chromium build: CHROME=/path/to/chrome-headless-shell
//   - auth.rate_limit.email_sent raised above 2 in the local config (this test signs in twice by email)
//   API_URL=... ANON_KEY=... SERVICE_ROLE_KEY=... CHROME=... node portal.mjs
// Start from a fresh database (supabase db reset): permit 900001 must not be signed up yet.
// It serves stores/ with a local config.js, signs a store up by email code (read from the local mail
// catcher), approves it as a Drinkpicks admin, has a host send a party list, quotes it in the browser,
// has the host pick the store, and walks the order to picked up. Screenshots go to SHOTS (default /tmp/portal-shots).
import { chromium } from 'playwright';
import { createClient } from '@supabase/supabase-js';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const API = process.env.API_URL ?? 'http://127.0.0.1:54321';
const ANON = process.env.ANON_KEY;
const SERVICE = process.env.SERVICE_ROLE_KEY;
const DB_URL = process.env.DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const MAIL = process.env.MAIL_URL ?? 'http://127.0.0.1:54324';
const PORTAL_DIR = resolve(process.env.PORTAL_DIR ?? join(dirname(fileURLToPath(import.meta.url)), '../../../stores'));
const SHOTS = process.env.SHOTS ?? '/tmp/portal-shots';
if (!ANON || !SERVICE) throw new Error('Set ANON_KEY and SERVICE_ROLE_KEY');
if (!/127\.0\.0\.1|localhost/.test(API + DB_URL)) throw new Error('Local stack only.');
mkdirSync(SHOTS, { recursive: true });

const admin = createClient(API, SERVICE, { auth: { persistSession: false } });
const sql = (q) => execFileSync('psql', [DB_URL, '-Atqc', q], { encoding: 'utf8' }).trim();
let passed = 0;
const failures = [];
function check(name, ok, detail) {
  if (ok) passed++;
  else failures.push(`${name}${detail === undefined ? '' : ` -> ${String(detail).slice(0, 300)}`}`);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
}

const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https:; font-src 'self'; " +
  `connect-src 'self' ${API} ${API.replace(/^http/, 'ws')}; media-src 'self' blob:`;
// Serve the portal with a config.js that points at the local stack.
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ttf': 'font/ttf' };
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path === '/config.js') {
    res.writeHead(200, { 'content-type': 'text/javascript' });
    return res.end(`window.DRINKPICKS_STORES=${JSON.stringify({ url: API, anonKey: ANON })};`);
  }
  const file = join(PORTAL_DIR, path === '/' ? 'index.html' : path);
  if (!file.startsWith(PORTAL_DIR) || !existsSync(file)) {
    res.writeHead(404);
    return res.end();
  }
  // The same Content-Security-Policy the live site sends (see stores/README.md), so a violation fails the test.
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'content-security-policy': CSP });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(8091, '127.0.0.1', r));
const PORTAL = 'http://127.0.0.1:8091/';

async function codeFor(email) {
  for (let i = 0; i < 40; i++) {
    const r = await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`).then((x) => x.json());
    const m = r.messages?.[0];
    if (m) {
      const full = await fetch(`${MAIL}/api/v1/message/${m.ID}`).then((x) => x.json());
      const code = (full.Text || full.HTML || '').match(/\b(\d{6})\b/);
      if (code) return code[1];
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('No sign-in email for ' + email);
}

async function signIn(page, email) {
  await page.goto(PORTAL);
  await page.getByLabel('Store email').fill(email);
  await page.getByRole('button', { name: 'Email me a sign-in code' }).click();
  await page.getByText('Enter your code').waitFor();
  await page.getByLabel('Sign-in code').fill(await codeFor(email));
}

const browser = await chromium.launch({ executablePath: process.env.CHROME });
const errors = [];
const watch = (page, who) => {
  page.on('pageerror', (e) => errors.push(`${who}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`${who}: ${m.text()}`));
};

const stamp = Date.now();
const storeEmail = `owner-${stamp}@store.example`;
const bossEmail = `boss-${stamp}@drinkpicks.example`;

// ------------------------------------------------------------------ a store signs up
const storeCtx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
const sp = await storeCtx.newPage();
watch(sp, 'store');
await signIn(sp, storeEmail);
await sp.getByLabel('TABC permit number').waitFor();
check('a new login lands on the permit step', true);
await sp.screenshot({ path: `${SHOTS}/01-permit.png` });

await sp.getByLabel('TABC permit number').fill('900003');
await sp.getByRole('button', { name: 'Check my permit' }).click();
await sp.waitForFunction(() => document.querySelector('.err')?.textContent.trim().length > 0, null, { timeout: 10000 });
check('a bar permit is refused on screen', /off-premise|package|retail/i.test(await sp.locator('.err').textContent()), await sp.locator('.err').textContent());

await sp.getByLabel('TABC permit number').fill('900001');
await sp.getByRole('button', { name: 'Check my permit' }).click();
await sp.getByText('We found your permit').waitFor();
check('the TABC record shows before sign-up', (await sp.locator('.record').textContent()).includes('PLANO'));
await sp.screenshot({ path: `${SHOTS}/02-found.png` });
await sp.getByLabel('Store name hosts see').fill('Legacy Wine & Spirits');
await sp.getByLabel('Store phone').fill('(972) 555-0101');
await sp.getByRole('button', { name: 'Send for review' }).click();
check('sign-up asks for the checkout system first', (await sp.locator('.err').last().textContent()).includes('checkout system'));
await sp.getByLabel('Checkout system').selectOption('clover');
await sp.getByLabel('Do you already take orders through a delivery or pickup app?').selectOption('cityhive');
await sp.screenshot({ path: `${SHOTS}/02b-details.png`, fullPage: true });
await sp.getByRole('button', { name: 'Send for review' }).click();
await sp.getByText('Your store is in review').waitFor();
check('after sign-up the store waits for review', true);
await sp.screenshot({ path: `${SHOTS}/03-review.png` });
const storeId = sql(`select id from public.stores where tabc_license_id='900001'`);
check('the store row exists, pending', sql(`select status from public.stores where id='${storeId}'`) === 'pending');
check('the checkout answer is saved', sql(`select checkout_system||'|'||order_hub from public.stores where id='${storeId}'`) === 'clover|cityhive');
// The free geocoders aren't reachable from the test machine; put the store on the map as they would.
sql(`update public.stores set lat=33.0198, lon=-96.6989 where id='${storeId}'`);

// ------------------------------------------------------------------ Drinkpicks approves it
const bossCtx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
const bp = await bossCtx.newPage();
watch(bp, 'admin');
const { data: bossUser } = await admin.auth.admin.createUser({ email: bossEmail, email_confirm: true });
sql(`insert into private.app_admin (user_id) values ('${bossUser.user.id}')`);
await signIn(bp, bossEmail);
await bp.getByRole('heading', { name: 'Review stores' }).waitFor();
check('an admin with no store lands on Review', true);
await bp.screenshot({ path: `${SHOTS}/04-admin.png` });
await bp.getByRole('button', { name: 'Approve' }).first().click();
await bp.getByText('Saved').first().waitFor();
check('admin approves in the portal', sql(`select status from public.stores where id='${storeId}'`) === 'approved');

// The store's open page hears about it live and moves on.
// Live alert first; the once-a-minute catch-up covers a missed one.
await sp.getByText('No open lists near you right now').waitFor({ timeout: 75000 });
check('the store page updates live when approved', true);

// ------------------------------------------------------------------ a host sends a list
const { data: hostUser } = await admin.auth.admin.createUser({ email: `host-${stamp}@example.invalid`, password: `pw-${stamp}-x`, email_confirm: true });
const hostClient = createClient(API, ANON, { auth: { persistSession: false } });
const hs = await hostClient.auth.signInWithPassword({ email: `host-${stamp}@example.invalid`, password: `pw-${stamp}-x` });
const hostJwt = hs.data.session.access_token;
const hostCall = (body) =>
  fetch(`${API}/functions/v1/party-quotes`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: ANON, authorization: `Bearer ${hostJwt}` }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, body: await r.json() }));
const base = new Date();
base.setUTCDate(base.getUTCDate() + 5);
base.setUTCDate(base.getUTCDate() + ((6 - base.getUTCDay() + 7) % 7));
const partyAt = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate(), 19 + 6)).toISOString(); // about 7 PM Central
const invite = sql(`insert into public.invites (owner, local_party_id, title, host_name, starts_at, place_name, address, lat, lon, geo_query, status, registry_on, time_zone)
  values ('${hostUser.user.id}', 'portal-${stamp}', 'Birthday', 'Morgan Host', '${partyAt}', 'Home', '1 Host Way, Plano, TX 75093', 33.03, -96.70, '1 Host Way, Plano, TX 75093', 'active', true, 'America/Chicago') returning id`).split('\n')[0];
sql(`insert into public.registry_items (invite_id, name, category, qty_needed, qty_host_has, status, position) values
  ('${invite}', 'Tito''s Handmade Vodka 750 ml', 'vodka', 3, 1, 'listed', 0),
  ('${invite}', 'Espolon Blanco 750 ml', 'tequila', 2, 0, 'listed', 1),
  ('${invite}', 'La Marca Prosecco 750 ml', 'bubbly', 4, 0, 'listed', 2)`);
const tequila = sql(`select id from public.registry_items where invite_id='${invite}' and category='tequila'`);
sql(`insert into public.registry_claims (item_id, invite_id, voter_key, name) values ('${tequila}', '${invite}', 'portal_voter_key_0001', 'Dana Guest')`);
let r = await hostCall({ action: 'open', invite_id: invite, hours: 4 });
check('host opens quotes', r.status === 200 && r.body.stores_told === 1, JSON.stringify(r));

await sp.locator('.toast').filter({ hasText: /party|list/i }).first().waitFor({ timeout: 15000 });
check('the store gets a live alert', true);
await sp.locator('a.party').first().waitFor({ timeout: 10000 });
check('the party list shows up without a reload', (await sp.locator('a.party').count()) === 1);
await sp.screenshot({ path: `${SHOTS}/05-parties.png` });
check('the store sees first names nowhere on the list card', !(await sp.locator('a.party').textContent()).includes('Morgan'));

// ------------------------------------------------------------------ the store quotes
await sp.locator('a.party').first().click();
await sp.getByRole('button', { name: 'Send quote' }).waitFor();
await sp.getByLabel(/Price per bottle for Tito/).fill('24.99');
await sp.getByLabel(/Price per bottle for Espolon/).fill('26');
await sp.getByRole('button', { name: /Raise Espolon/ }).click();
check('the $1 stepper raises the price', (await sp.getByLabel(/Price per bottle for Espolon/).inputValue()) === '27.00');
await sp.getByLabel(/Barcode for Tito/).fill('082000727606');
// Prosecco is out of stock.
await sp.locator('.line').nth(2).getByLabel('In stock').uncheck();
await sp.getByRole('button', { name: 'Send quote' }).click();
check('a quote without a ready time is stopped', (await sp.locator('.summary .err').textContent()).includes('ready'));
await sp.locator('.slot').first().click();
const shownTotal = await sp.locator('.summary .big').textContent();
check('the total adds up (2 × $24.99 + 2 × $27.00)', shownTotal.trim() === '$103.98', shownTotal);
await sp.screenshot({ path: `${SHOTS}/06-quote.png`, fullPage: true });
await sp.getByRole('button', { name: 'Send quote' }).click();
await sp.locator('.toast').filter({ hasText: 'Quote sent' }).waitFor();
await sp.getByRole('button', { name: 'Update quote' }).waitFor();
check('the page now offers to update the quote', true);
const bid = sql(`select id||'|'||subtotal_cents||'|'||items_covered||'|'||items_total from public.party_bids where invite_id='${invite}'`).split('|');
check('the quote is saved: $103.98, 2 of 3 drinks', bid[1] === '10398' && bid[2] === '2' && bid[3] === '3', bid.join('|'));
check('the bottle barcode is saved with the quote', sql(`select barcode from public.party_bid_items where bid_id='${bid[0]}' and barcode is not null`) === '082000727606');
await sp.goto(PORTAL + '#sent');
await sp.locator('.sent').first().waitFor();
check('Bids sent lists the quote', (await sp.locator('.sent').first().textContent()).includes('$103.98'));
await sp.screenshot({ path: `${SHOTS}/06b-sent.png` });

// ------------------------------------------------------------------ the host picks this store
r = await hostCall({ action: 'pick', invite_id: invite, bid_id: bid[0] });
check('host picks the store', r.status === 200, JSON.stringify(r));
await sp.locator('.win').waitFor({ timeout: 15000 });
check('the store hears it won, live, full screen', (await sp.locator('.win').textContent()).includes('Order won'));
await sp.waitForTimeout(700);
await sp.screenshot({ path: `${SHOTS}/06c-win.png` });
check('the Orders badge counts the new order', (await sp.locator('.nav [data-badge=orders]').textContent()) === '1');
await sp.locator('.win').getByRole('link', { name: 'See the order' }).click();
await sp.getByText('Morgan’s party').waitFor();
await sp.locator('.win').waitFor({ state: 'detached' });
check('See the order opens the order', /#order\//.test(sp.url()));
check('the order shows the host’s first name only', !(await sp.locator('.order').textContent()).includes('Host'));
check('the order shows who is coming to buy what', /Guests coming to buy\s*Dana\s*1 × Espolon/.test(await sp.locator('.order').textContent()), await sp.locator('.order').textContent());
await sp.screenshot({ path: `${SHOTS}/07-order.png`, fullPage: true });
// The register view shows one bottle at a time with a real barcode.
await sp.getByRole('button', { name: 'Scan at register' }).click();
await sp.locator('.reg').waitFor();
check('the register view starts at bottle 1', (await sp.locator('.reg').textContent()).includes('Bottle 1 of'));
check('the register view draws a scannable barcode', (await sp.locator('.reg svg rect').count()) > 20);
await sp.waitForTimeout(500);
await sp.screenshot({ path: `${SHOTS}/07b-register.png` });
await sp.keyboard.press('ArrowRight');
check('the arrow key moves to the next bottle', (await sp.locator('.reg').textContent()).includes('Bottle 2 of'));
await sp.keyboard.press('Escape');
await sp.locator('.reg').waitFor({ state: 'detached' });
check('Esc closes the register view', true);
for (const [btn, status] of [['Accept order', 'accepted'], ['Mark ready', 'ready'], ['Mark picked up', 'completed']]) {
  await sp.getByRole('button', { name: btn }).click();
  await sp.locator('.toast').last().waitFor();
  await sp.waitForFunction((s) => document.querySelector('.order .pill')?.textContent.length > 0 && !document.querySelector('[aria-busy]'), status);
  await sp.waitForTimeout(400);
  check(`order moves to ${status}`, sql(`select status from public.store_orders where bid_id='${bid[0]}'`) === status);
}

// ------------------------------------------------------------------ the rest of the portal
await sp.goto(PORTAL + '#earnings');
await sp.locator('.stat').first().waitFor();
check('earnings count the picked-up order', (await sp.locator('main').textContent()).includes('$103.98'), await sp.locator('main').textContent());
await sp.screenshot({ path: `${SHOTS}/07c-earnings.png` });
await sp.goto(PORTAL + '#settings');
await sp.getByLabel('How far you serve, in miles').fill('12');
await sp.getByRole('button', { name: 'Save changes' }).click();
await sp.locator('.toast').filter({ hasText: 'Saved' }).waitFor();
check('settings save', sql(`select serve_radius_mi from public.stores where id='${storeId}'`) === '12');
await sp.goto(PORTAL + '#team');
await sp.getByLabel('Email').fill(`staff-${stamp}@store.example`);
await sp.getByRole('button', { name: 'Add' }).click();
await sp.getByText('hasn’t signed in yet').waitFor();
check('an owner adds staff', true);
await sp.goto(PORTAL + '#billing');
await sp.getByText('Free until').waitFor();
check('billing shows the free months', true);
await sp.screenshot({ path: `${SHOTS}/08-billing.png` });
await sp.goto(PORTAL + '#alerts');
await sp.locator('.alert').first().waitFor();
check('alerts list what happened', (await sp.locator('.alert').count()) >= 3);
await sp.waitForTimeout(800);
check('opening alerts marks them read', sql(`select count(*) from public.store_alerts where store_id='${storeId}' and read_at is null`) === '0');

// Phone size.
const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, storageState: await storeCtx.storageState() });
const pp = await phone.newPage();
watch(pp, 'phone');
await pp.goto(PORTAL + '#orders');
await pp.getByText('Morgan’s party').waitFor();
check('the tab bar shows on a phone', await pp.locator('.tabs').isVisible());
await pp.screenshot({ path: `${SHOTS}/09-phone-orders.png`, fullPage: true });
await pp.goto(PORTAL + '#alerts');
await pp.locator('.alert').first().waitFor();
await pp.screenshot({ path: `${SHOTS}/10-phone-alerts.png` });
// Tablet at the counter, both ways round.
for (const [w, hgt, tag] of [[1024, 768, 'landscape'], [768, 1024, 'portrait']]) {
  const tab = await browser.newContext({ viewport: { width: w, height: hgt }, deviceScaleFactor: 2, hasTouch: true, storageState: await storeCtx.storageState() });
  const tp = await tab.newPage();
  watch(tp, 'tablet-' + tag);
  await tp.goto(PORTAL + '#orders');
  await tp.getByText('Morgan’s party').waitFor();
  await tp.waitForTimeout(400);
  await tp.screenshot({ path: `${SHOTS}/11-tablet-${tag}-orders.png` });
  await tp.goto(PORTAL + '#earnings');
  await tp.locator('.stat').first().waitFor();
  await tp.waitForTimeout(400);
  await tp.screenshot({ path: `${SHOTS}/12-tablet-${tag}-earnings.png` });
  await tab.close();
}
check('tablet layouts load without errors', true);

// Signing out returns to the sign-in page.
await sp.goto(PORTAL + '#team');
await sp.getByRole('button', { name: 'Sign out' }).last().click();
await sp.getByText('Win party orders near your store.').waitFor();
check('sign out returns to sign in', true);

check('no script errors in the browser', errors.length === 0, errors.join(' | '));
await browser.close();
server.close();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
  console.log(failures.map((f) => ' - ' + f).join('\n'));
  process.exit(1);
}
