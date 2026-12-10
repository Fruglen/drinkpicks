// Sets the password of the App Review demo account. Glen runs this himself:
//   node tools/set-demo-password.mjs
// With no email given, it reads the demo email from app-store/REVIEW-NOTES.local.md (git-ignored).
// The password is typed at a prompt that shows only stars, and sent straight to Supabase over HTTPS.
// The same password is then put in App Store Connect (version 1.0, App Review Information, Password),
// so the two always match. It needs the App Store Connect API key in app/.env.local.
// It is never printed, logged or saved to a file.
//   node tools/set-demo-password.mjs --check-apple   only checks that App Store Connect can be reached
import { execSync } from 'node:child_process';
import { createPrivateKey, sign } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

const REF = 'wtwsgpeluvzedixeaarl';
const NOTES = new URL('../app-store/REVIEW-NOTES.local.md', import.meta.url);

function demoEmailFromNotes() {
  if (!existsSync(NOTES)) return null;
  const m = readFileSync(NOTES, 'utf8').match(/review-[0-9a-f]+@drinkpicks\.invalid/);
  return m ? m[0] : null;
}

// App Store Connect: the review details of the version that is being prepared.
const ASC_APP = '6843288485';
function ascEnv() {
  const file = new URL('../app/.env.local', import.meta.url);
  if (!existsSync(file)) return {};
  return Object.fromEntries(
    readFileSync(file, 'utf8')
      .split('\n')
      .map((l) => l.match(/^\s*(ASC_[A-Z_]+)\s*=\s*"?([^"\n]*)"?\s*$/))
      .filter(Boolean)
      .map((m) => [m[1], m[2]]),
  );
}
async function asc(method, path, body) {
  const env = ascEnv();
  if (!env.ASC_KEY_ID || !env.ASC_ISSUER_ID || !env.ASC_KEY_PATH) throw new Error('No App Store Connect API key in app/.env.local');
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const data = `${b64({ alg: 'ES256', kid: env.ASC_KEY_ID, typ: 'JWT' })}.${b64({ iss: env.ASC_ISSUER_ID, iat: now, exp: now + 600, aud: 'appstoreconnect-v1' })}`;
  const sig = sign('sha256', Buffer.from(data), { key: createPrivateKey(readFileSync(env.ASC_KEY_PATH)), dsaEncoding: 'ieee-p1363' }).toString('base64url');
  const r = await fetch(`https://api.appstoreconnect.apple.com${path}`, { method, headers: { Authorization: `Bearer ${data}.${sig}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  return { ok: r.ok, status: r.status, json: text ? JSON.parse(text) : {} };
}
/** The review details of the version in "Prepare for Submission" (or null). */
async function reviewDetail() {
  const v = await asc('GET', `/v1/apps/${ASC_APP}/appStoreVersions?filter[appStoreState]=PREPARE_FOR_SUBMISSION,DEVELOPER_REJECTED,REJECTED,METADATA_REJECTED&limit=1`);
  const version = v.json.data?.[0];
  if (!version) return null;
  const d = await asc('GET', `/v1/appStoreVersions/${version.id}/appStoreReviewDetail`);
  return d.json.data ? { id: d.json.data.id, version: version.attributes.versionString, hasPassword: !!d.json.data.attributes.demoAccountPassword } : null;
}

if (process.argv.includes('--check-apple')) {
  const d = await reviewDetail();
  console.log(d ? `App Store Connect reached. Version ${d.version}. Password box is ${d.hasPassword ? 'filled' : 'empty'}.` : 'No version is being prepared in App Store Connect.');
  process.exit(0);
}

const EMAIL = process.argv.slice(2).find((a) => !a.startsWith('--')) || demoEmailFromNotes();
if (!EMAIL) {
  console.error('Could not find the demo email in app-store/REVIEW-NOTES.local.md. Nothing changed.');
  process.exit(1);
}

// Asks for a password without showing it. Each key shows as a star, so it is clear the typing is landing.
function hidden(question) {
  return new Promise((resolve) => {
    const input = process.stdin;
    process.stdout.write(question);
    input.setRawMode(true);
    input.resume();
    input.setEncoding('utf8');
    let typed = '';
    const onData = (chunk) => {
      if (chunk.startsWith('\u001b')) return; // arrow keys and the like
      for (const c of chunk) {
        if (c === '\r' || c === '\n') {
          input.setRawMode(false);
          input.pause();
          input.off('data', onData);
          process.stdout.write('\n');
          return resolve(typed);
        }
        if (c === '\u0003') {
          input.setRawMode(false);
          process.stdout.write('\nStopped. Nothing changed.\n');
          process.exit(130);
        }
        if (c === '\u007f' || c === '\b') {
          if (typed.length) {
            typed = typed.slice(0, -1);
            process.stdout.write('\b \b');
          }
          continue;
        }
        if (c < ' ') continue;
        typed += c;
        process.stdout.write('*');
      }
    };
    input.on('data', onData);
  });
}

let token = execSync('security find-generic-password -s "Supabase CLI" -w', { encoding: 'utf8' }).trim();
if (token.startsWith('go-keyring-base64:')) token = Buffer.from(token.slice(18), 'base64').toString('utf8');

const keys = await (await fetch(`https://api.supabase.com/v1/projects/${REF}/api-keys?reveal=true`, { headers: { Authorization: `Bearer ${token}` } })).json();
const svc = keys.find((k) => k.name === 'service_role')?.api_key;
if (!svc) throw new Error('Could not read the project key. Run: supabase login');
const H = { apikey: svc, Authorization: `Bearer ${svc}`, 'Content-Type': 'application/json' };

const list = await (await fetch(`https://${REF}.supabase.co/auth/v1/admin/users?per_page=200`, { headers: H })).json();
const user = (list.users ?? []).find((u) => u.email === EMAIL);
if (!user) throw new Error(`No account with email ${EMAIL}`);

// Asks until the password is long enough and typed the same twice. Says what was wrong in plain words.
let pw = '';
for (;;) {
  pw = await hidden(`New password for ${EMAIL} (shows as stars, 12 or more characters): `);
  if (pw.length < 12) {
    console.log(`Too short: that was ${pw.length} characters. Use 12 or more. Nothing changed. Try again.\n`);
    continue;
  }
  const again = await hidden('Type it again: ');
  if (pw !== again) {
    console.log('The two did not match. Nothing changed. Try again.\n');
    continue;
  }
  break;
}

const r = await fetch(`https://${REF}.supabase.co/auth/v1/admin/users/${user.id}`, { method: 'PUT', headers: H, body: JSON.stringify({ password: pw }) });
if (!r.ok) {
  console.log(`Failed (${r.status}). Nothing changed.`);
  process.exit(1);
}
console.log(`Done. Password set for ${EMAIL}.`);
// The same password goes into App Store Connect, so App Review signs in with what was just set.
try {
  const d = await reviewDetail();
  if (!d) throw new Error('no version is being prepared');
  const a = await asc('PATCH', `/v1/appStoreReviewDetails/${d.id}`, { data: { type: 'appStoreReviewDetails', id: d.id, attributes: { demoAccountRequired: true, demoAccountName: EMAIL, demoAccountPassword: pw } } });
  console.log(a.ok ? `Done. The same password is now in App Store Connect (version ${d.version}, App Review Information).` : `App Store Connect did not take it (${a.status}). Type it there yourself: App Review Information, Password.`);
} catch (e) {
  console.log(`Could not reach App Store Connect (${e.message}). Type the password there yourself: App Review Information, Password.`);
}
