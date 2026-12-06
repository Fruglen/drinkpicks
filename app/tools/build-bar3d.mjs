// Builds the 3D bar page that My Bar shows in a WebView: three.js plus src/bar3d/scene.ts in one
// HTML string, written to src/bar3d/web-bundle.ts. Run from app/ after changing the 3D code:
//   node tools/build-bar3d.mjs
import { build } from 'esbuild';
import fs from 'node:fs';

const root = decodeURIComponent(new URL('../', import.meta.url).pathname);
const out = await build({
  entryPoints: [`${root}src/bar3d/web/entry.ts`],
  bundle: true,
  format: 'iife',
  minify: true,
  target: 'safari16',
  write: false,
  alias: { '@': `${root}src` },
  legalComments: 'none',
});
const js = out.outputFiles[0].text;
const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><style>html,body{margin:0;padding:0;background:#1a0f0b;overflow:hidden}canvas{display:block}</style></head><body><canvas id="c"></canvas><script>${js.replace(/<\/script/gi, '<\\/script')}</script></body></html>`;
const file = `${root}src/bar3d/web-bundle.ts`;
fs.writeFileSync(
  file,
  `// Made by tools/build-bar3d.mjs from src/bar3d (three.js ${JSON.parse(fs.readFileSync(`${root}node_modules/three/package.json`, 'utf8')).version}). Do not edit by hand.\nexport const BAR3D_HTML = ${JSON.stringify(html)};\n`,
);
console.log(`wrote src/bar3d/web-bundle.ts (${Math.round(html.length / 1024)} KB)`);
