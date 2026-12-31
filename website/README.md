# Drinkpicks website

Marketing site plus the store-required pages (privacy, terms, support, account deletion).
Static HTML/CSS/JS, matching the app's design tokens (app/src/design/tokens.ts).

- `src/pages/*.html` page bodies (meta in the first comment line)
- `src/build.mjs` wraps them with the shared header, footer and icon sprite into `public/`
- `src/hero3d.src.js` the Three.js back bar; bundled to `assets/js/hero3d.js` with
  `npx esbuild src/hero3d.src.js --bundle --minify --format=iife --target=es2020 --outfile=assets/js/hero3d.js` (needs `three`)
- `invites/i` the guest invite page (`/i?t=<token>`), `invites/p` the shared party page (`/p?t=<token>`).
  The app builds these links (`SITE` in app/src/lib/links.ts). Old links on GitHub Pages keep their own copy in `docs/`.
  Their security rules are in `vercel.json`; the pages have no inline scripts or styles.
- Build: `node src/build.mjs` (Vercel runs this; output dir `public`)
