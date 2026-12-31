// Builds the static site into website/public from src/pages + shared partials.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const out = path.join(root, 'public');
const SITE = 'https://drinkpicks.vercel.app';
const icons = fs.readFileSync(path.join(here, 'icons.svg'), 'utf8').replace(/\n/g, '');
const year = new Date().getFullYear();

const photos = JSON.parse(fs.readFileSync(path.join(here, 'brand-photos.json'), 'utf8'));
const byKey = Object.fromEntries(photos.map((p) => [p.key, p]));
// {{u:key:W:H}} -> local image built by tools/scenes.py from the brand's own packshot; {{alt:key}} -> product name
// scene-* and lens-* are compositions of several bottles; any other key is one bottle (b-<key>.webp).
const IMGV = 3;
// App Store link. Leave empty until Apple approves Drinkpicks, then paste the
// app's App Store address here and redeploy: every badge and "Get the app" turns into a real download link.
const APP_STORE_URL = 'https://apps.apple.com/app/id6843288485';
const esc = (v) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
const stores = () => {
  const apple = APP_STORE_URL
    ? `<a class="store" href="${esc(APP_STORE_URL)}" rel="noopener">${ico('phone')}<span class="store-t"><small>Download on the</small><span>App Store</span></span></a>`
    : `<p class="store store-soon">${ico('phone')}<span class="store-t"><small>Coming soon to the</small><span>App Store</span></span></p>`;
  const play = `<p class="store store-soon">${ico('play')}<span class="store-t"><small>Coming soon to</small><span>Google Play</span></span></p>`;
  return apple + '\n        ' + play;
};
const navCta = () => APP_STORE_URL
  ? `<a class="btn btn-sm nav-cta" href="${esc(APP_STORE_URL)}" rel="noopener">Get the app</a>`
  : `<a class="btn btn-sm nav-cta" href="/#get">Get the app</a>`;

const purl = (k) => {
  if (/^(scene|lens)-/.test(k)) { if (!fs.existsSync(path.join(root, 'assets/img/photos', k + '.webp'))) throw new Error('no image ' + k); return `/assets/img/photos/${k}.webp?v=${IMGV}`; }
  if (!byKey[k]) throw new Error('no photo ' + k);
  return `/assets/img/photos/b-${k}.webp?v=${IMGV}`;
};
const creditsList = () => photos.map((p) => `<figure class="cr-item"><img src="${purl(p.key)}" width="180" height="240" alt="${p.product}" loading="lazy"><figcaption><b>${p.product}</b><span>Photo from <a href="https://${p.site}" rel="noopener">${p.site}</a>, © ${p.brand} brand owner</span></figcaption></figure>`).join('\n');

const ico = (n) => `<svg aria-hidden="true"><use href="#i-${n}"/></svg>`;

const head = ({ title, desc, url, extra = '' }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title}</title>
<meta name="description" content="${desc}">
<link rel="canonical" href="${SITE}${url}">
<meta name="theme-color" content="#140D0F">
<meta name="color-scheme" content="dark">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Drinkpicks">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${desc}">
<meta property="og:url" content="${SITE}${url}">
<meta property="og:image" content="${SITE}/assets/img/og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/assets/img/icon-32.png" sizes="32x32">
<link rel="icon" href="/assets/img/icon-64.png" sizes="64x64">
<link rel="apple-touch-icon" href="/assets/img/icon-180.png">
<link rel="preload" href="/assets/fonts/DMSerifDisplay_400Regular.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/Inter_400Regular.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/css/site.css?v=__V__">
<link rel="stylesheet" href="/assets/css/fx.css?v=__V__">
<script>document.documentElement.classList.add('js')</script>
${extra}
</head>`;

const nav = (current) => {
  const link = (href, label) => `<a href="${href}"${current === href ? ' aria-current="page"' : ''}>${label}</a>`;
  return `<a class="skip" href="#main">Skip to content</a>
<header class="nav" id="nav">
  <div class="wrap">
    <a class="brand" href="/" aria-label="Drinkpicks home"><img src="/assets/img/icon-64.png" width="34" height="34" alt="">Drinkpicks</a>
    <nav class="nav-links" id="nav-links" aria-label="Main">
      ${link('/bar', 'My bar')}
      ${link('/parties', 'Parties')}
      ${link('/restock', 'Restock')}
      ${link('/features', 'Features')}
      ${link('/about', 'About')}
      ${link('/support', 'Support')}
      ${navCta()}
    </nav>
    <button class="menu-btn" id="menu-btn" type="button" aria-label="Open menu" aria-expanded="false" aria-controls="nav-links">${ico('menu')}</button>
  </div>
</header>`;
};

const footer = `<footer class="footer">
  <div class="wrap">
    <div class="footer-grid">
      <div>
        <a class="brand" href="/"><img src="/assets/img/icon-64.png" width="34" height="34" alt="">Drinkpicks</a>
        <p class="resp">Your home bar and party drink planner. Drinkpicks never sells, prices or delivers alcohol. For adults 21 and over. Please drink responsibly.</p>
      </div>
      <div>
        <h4>App</h4>
        <ul>
          <li><a href="/bar">My bar</a></li>
          <li><a href="/parties">Parties &amp; invites</a></li>
          <li><a href="/restock">Restock</a></li>
          <li><a href="/features">All features</a></li>
          <li><a href="/about">About</a></li>
        </ul>
      </div>
      <div>
        <h4>Help &amp; legal</h4>
        <ul>
          <li><a href="/support">Support</a></li>
          <li><a href="/privacy">Privacy Policy</a></li>
          <li><a href="/terms">Terms of Use</a></li>
          <li><a href="/delete-account">Delete your account</a></li>
          <li><a href="/credits">Photo credits</a></li>
        </ul>
      </div>
    </div>
    <div class="fine">
      <span>&copy; ${year} Drinkpicks LLC. All rights reserved.</span>
      <span>Apple, iPhone and App Store are trademarks of Apple Inc. Google Play and Android are trademarks of Google LLC. Store names belong to their owners; Drinkpicks isn't affiliated with them.</span>
      <span>Drink brand names, labels and marks shown on this site belong to their owners. They appear as examples of bottles people keep at home. No endorsement or partnership is implied. Bottle photos come from each brand's own website; see <a href="/credits">photo credits</a>.</span>
    </div>
  </div>
</footer>`;

function render(src) {
  const m = src.match(/^<!--\s*([\s\S]*?)-->\n/);
  const meta = JSON.parse(m[1]);
  let body = src.slice(m[0].length);
  for (let i = 0; i < 3; i++) body = body.replace(/\{\{part:([a-z-]+)\}\}/g, (_, n) => fs.readFileSync(path.join(here, 'parts', `${n}.html`), 'utf8'));
  if (meta.modal) body += fs.readFileSync(path.join(here, 'partials', 'modal.html'), 'utf8');
  if (meta.gate) body += fs.readFileSync(path.join(here, 'partials', 'age.html'), 'utf8');
  body = body.replaceAll('{{stores}}', stores());
  body = body.replace(/\{\{ico:([a-z-]+)\}\}/g, (_, n) => ico(n));
  body = body.replace(/\{\{u:([a-z0-9-]+):(\d+):(\d+)\}\}/g, (_, k) => purl(k));
  body = body.replace(/\{\{alt:([a-z0-9-]+)\}\}/g, (_, k) => byKey[k].product);
  body = body.replace('{{credits}}', creditsList());
  const scripts = (meta.scripts || ['/assets/js/main.js']).map((s) => `<script src="${s}?v=__V__" defer></script>`).join('\n');
  return `${head(meta)}
<body class="${meta.bodyClass || ''}">
${icons}
${nav(meta.url)}
<main id="main">
${body}
</main>
${footer}
${scripts}
</body>
</html>
`;
}

// copy assets
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(root, 'assets'), path.join(out, 'assets'), { recursive: true });
// store portal (static app, served at /stores)
fs.cpSync(path.join(root, 'stores'), path.join(out, 'stores'), { recursive: true });
// guest invite and party pages (static, served at /i and /p; links look like /i?t=<token>)
fs.cpSync(path.join(root, 'invites/i'), path.join(out, 'i'), { recursive: true });
fs.cpSync(path.join(root, 'invites/p'), path.join(out, 'p'), { recursive: true });
const version = Date.now().toString(36);
for (const f of fs.readdirSync(path.join(here, 'pages'))) {
  if (!f.endsWith('.html')) continue;
  const html = render(fs.readFileSync(path.join(here, 'pages', f), 'utf8')).replaceAll('__V__', version);
  const name = f.replace('.html', '');
  const dest = name === 'index' || name === '404' ? path.join(out, `${name}.html`) : path.join(out, name, 'index.html');
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, html);
}
for (const f of ['robots.txt', 'sitemap.xml']) {
  if (fs.existsSync(path.join(here, f))) fs.copyFileSync(path.join(here, f), path.join(out, f));
}
console.log('built', out);
