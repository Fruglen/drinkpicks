#!/usr/bin/env node
// Uploads the iPhone 6.9" screenshots in app-store/screenshots/ to an App Store version (en-US).
// Uses the App Store Connect API key in app/.env.local (ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_PATH).
// Never prints the key. Never submits anything for review.
//
//   node tools/asc-screenshots.mjs <appStoreVersionId>            upload (skips if the set already has screenshots)
//   node tools/asc-screenshots.mjs <appStoreVersionId> --replace  delete the set's screenshots first, then upload
//   node tools/asc-screenshots.mjs <appStoreVersionId> --ipad     the 13-inch iPad screenshots in app-store/screenshots/ipad/
import { Buffer } from 'node:buffer';
import { createHash, createPrivateKey, sign } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const appDir = join(here, '..');
// `--ipad` uploads app-store/screenshots/ipad to the 13-inch iPad slot instead (2064 x 2752).
const ipad = process.argv.includes('--ipad');
const shotsDir = join(appDir, '..', 'app-store', 'screenshots', ...(ipad ? ['ipad'] : []));
const DISPLAY_TYPE = ipad ? 'APP_IPAD_PRO_3GEN_129' : 'APP_IPHONE_67'; // Apple's slots: 13" iPad, or 6.9" and 6.7" iPhone
const API = 'https://api.appstoreconnect.apple.com';

const env = Object.fromEntries(
  readFileSync(join(appDir, '.env.local'), 'utf8')
    .split('\n')
    .map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"\n]*)"?\s*$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2]]),
);
for (const k of ['ASC_KEY_ID', 'ASC_ISSUER_ID', 'ASC_KEY_PATH']) if (!env[k]) throw new Error(`Missing ${k} in app/.env.local`);

const versionId = process.argv[2];
const replace = process.argv.includes('--replace');
if (!versionId) throw new Error('Usage: node tools/asc-screenshots.mjs <appStoreVersionId> [--replace]');

const b64url = (b) => Buffer.from(b).toString('base64url');
function token() {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: 'ES256', kid: env.ASC_KEY_ID, typ: 'JWT' }));
  const body = b64url(JSON.stringify({ iss: env.ASC_ISSUER_ID, iat: now, exp: now + 15 * 60, aud: 'appstoreconnect-v1' }));
  const key = createPrivateKey(readFileSync(env.ASC_KEY_PATH));
  const sig = sign('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' });
  return `${head}.${body}.${b64url(sig)}`;
}

async function api(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} failed (${res.status}): ${text.slice(0, 600)}`);
  return text ? JSON.parse(text) : null;
}

const locs = await api('GET', `/v1/appStoreVersions/${versionId}/appStoreVersionLocalizations`);
const loc = locs.data.find((l) => l.attributes.locale === 'en-US') ?? locs.data[0];
if (!loc) throw new Error('No localization on this version');
console.log(`Localization: ${loc.attributes.locale}`);

const sets = await api('GET', `/v1/appStoreVersionLocalizations/${loc.id}/appScreenshotSets`);
let set = sets.data.find((s) => s.attributes.screenshotDisplayType === DISPLAY_TYPE);
if (!set) {
  set = (
    await api('POST', '/v1/appScreenshotSets', {
      data: { type: 'appScreenshotSets', attributes: { screenshotDisplayType: DISPLAY_TYPE }, relationships: { appStoreVersionLocalization: { data: { type: 'appStoreVersionLocalizations', id: loc.id } } } },
    })
  ).data;
  console.log(`Made a new ${ipad ? '13-inch iPad' : 'iPhone 6.9"'} screenshot set.`);
}

const existing = (await api('GET', `/v1/appScreenshotSets/${set.id}/appScreenshots`)).data;
if (existing.length && !replace) {
  console.log(`The set already has ${existing.length} screenshot(s). Nothing uploaded. Use --replace to swap them.`);
  process.exit(0);
}
for (const s of existing) await api('DELETE', `/v1/appScreenshots/${s.id}`);
if (existing.length) console.log(`Removed ${existing.length} old screenshot(s).`);

const files = readdirSync(shotsDir).filter((f) => f.endsWith('.png')).sort();
for (const name of files) {
  const path = join(shotsDir, name);
  const data = readFileSync(path);
  const shot = (
    await api('POST', '/v1/appScreenshots', {
      data: { type: 'appScreenshots', attributes: { fileName: name, fileSize: statSync(path).size }, relationships: { appScreenshotSet: { data: { type: 'appScreenshotSets', id: set.id } } } },
    })
  ).data;
  for (const op of shot.attributes.uploadOperations) {
    const headers = Object.fromEntries(op.requestHeaders.map((h) => [h.name, h.value]));
    const res = await fetch(op.url, { method: op.method, headers, body: data.subarray(op.offset, op.offset + op.length) });
    if (!res.ok) throw new Error(`Upload of ${name} failed (${res.status})`);
  }
  const md5 = createHash('md5').update(data).digest('hex');
  await api('PATCH', `/v1/appScreenshots/${shot.id}`, { data: { type: 'appScreenshots', id: shot.id, attributes: { uploaded: true, sourceFileChecksum: md5 } } });
  console.log(`Uploaded ${name}`);
}

// Apple checks each file after upload. Wait for the result.
for (let i = 0; i < 20; i++) {
  const now = (await api('GET', `/v1/appScreenshotSets/${set.id}/appScreenshots`)).data;
  const states = now.map((s) => `${s.attributes.fileName}: ${s.attributes.assetDeliveryState?.state}`);
  const failed = now.filter((s) => s.attributes.assetDeliveryState?.state === 'FAILED');
  if (failed.length) {
    for (const s of failed) console.log(`FAILED ${s.attributes.fileName}: ${JSON.stringify(s.attributes.assetDeliveryState.errors)}`);
    process.exit(1);
  }
  if (now.every((s) => s.attributes.assetDeliveryState?.state === 'COMPLETE')) {
    console.log(`All ${now.length} screenshots accepted by Apple.`);
    process.exit(0);
  }
  if (i === 19) console.log(states.join('\n'));
  await new Promise((r) => setTimeout(r, 5000));
}
console.log('Apple is still processing. Check the version page in a few minutes.');
