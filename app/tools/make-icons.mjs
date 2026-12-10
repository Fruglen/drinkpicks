// Generates the Drinkpicks app icon and splash mark from SVG.
// Run: npm run make-icons
// Icon: brass bottle-shoulder outline. Its fill line forms a mountain peak.
// Background: oxblood (#6B1A26) to ink (#140D0F). 1024x1024, no transparency.
import { Buffer } from 'node:buffer';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = (name) => path.join(here, '..', 'assets', 'brand', name);

const BRASS = '#C5A26B';

// Bottle outline (neck, shoulders, body) centred on 512.
const bottle =
  'M452 150 H572 V330 C572 380 700 420 724 520 V860 C724 884 704 904 680 904 H344 ' +
  'C320 904 300 884 300 860 V520 C324 420 452 380 452 330 Z';
// Fill line: a mountain range across the body. Main peak in the middle.
const peaks = 'M300 700 L392 628 L440 664 L520 566 L610 676 L652 644 L724 700';
const fill = `${peaks} V860 C724 884 704 904 680 904 H344 C320 904 300 884 300 860 Z`;

const mark = (stroke = 34) => `
  <clipPath id="body"><path d="${bottle}"/></clipPath>
  <path d="${fill}" fill="${BRASS}" fill-opacity="0.28" clip-path="url(#body)"/>
  <path d="${peaks}" fill="none" stroke="${BRASS}" stroke-width="${stroke * 0.8}" stroke-linejoin="round" stroke-linecap="round" clip-path="url(#body)"/>
  <path d="${bottle}" fill="none" stroke="${BRASS}" stroke-width="${stroke}" stroke-linejoin="round"/>
  <rect x="440" y="112" width="144" height="46" rx="12" fill="${BRASS}"/>`;

const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <radialGradient id="bg" cx="50%" cy="20%" r="95%">
      <stop offset="0%" stop-color="#6B1A26"/>
      <stop offset="100%" stop-color="#140D0F"/>
    </radialGradient>
  </defs>
  <rect width="1024" height="1024" fill="url(#bg)"/>
  <g transform="translate(512 512) scale(0.86) translate(-512 -508)">${mark()}</g>
</svg>`;

const splashSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <g transform="translate(512 512) scale(0.9) translate(-512 -508)">${mark(30)}</g>
</svg>`;

await sharp(Buffer.from(iconSvg)).flatten({ background: '#140D0F' }).removeAlpha().png().toFile(out('icon.png'));
await sharp(Buffer.from(splashSvg)).png().toFile(out('splash-mark.png'));
const meta = await sharp(out('icon.png')).metadata();
console.log(`icon.png ${meta.width}x${meta.height} alpha=${meta.hasAlpha}`);
