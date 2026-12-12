// Browser check of the guest invite page (docs/i) once a host has picked a store. LOCAL stack only.
// Run e2e.mjs first, then: API_URL=... ANON_KEY=... node guest-page.mjs <share token of the e2e party>
// It signs in as the e2e guest (her edit token), answers the 21+ question and checks the Where to buy card.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
const ROOT = '/home/claude/drinkpicks/docs';
const API = process.env.API_URL, ANON = process.env.ANON_KEY;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const srv = createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/p/config.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(`window.DRINKPICKS={url:${JSON.stringify(API)},anonKey:${JSON.stringify(ANON)}};`); }
  if (p.endsWith('/')) p += 'index.html';
  const f = resolve(join(ROOT, p));
  if (!f.startsWith(ROOT) || !existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': T[extname(f)] ?? 'application/octet-stream', 'content-security-policy': `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https: ${API}; font-src 'self'; connect-src 'self' ${API}` });
  res.end(readFileSync(f));
});
await new Promise((r) => srv.listen(8093, '127.0.0.1', r));
const b = await chromium.launch({ executablePath: '/home/claude/browsers/chrome-headless-shell/linux-143.0.7499.40/chrome-headless-shell-linux64/chrome-headless-shell' });
const pg = await b.newPage({ viewport: { width: 390, height: 844 } });
const errs = []; pg.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
const tok = process.argv[2];
await pg.goto('http://127.0.0.1:8093/i/?t=' + tok);
await pg.evaluate(([t]) => { localStorage.setItem('dp_inv_' + t, 'e2e-guest-edit-token-0123456789abcdefghijklmnop'); localStorage.setItem('dp_age21', '1'); }, [tok]);
await pg.reload();
await pg.waitForSelector('#buy-at:not([hidden])', { timeout: 15000 });
const txt = await pg.locator('#buy-at').innerText();
console.log(txt);
console.log('hint:', await pg.locator('#reg-hint').innerText());
await pg.locator('#buy-at').scrollIntoViewIfNeeded();
await pg.screenshot({ path: '/tmp/portal-shots/guest-store.png' });
console.log('errors:', errs);
await b.close(); srv.close();
