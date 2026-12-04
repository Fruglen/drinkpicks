// Sets the password of the App Review demo account. Glen runs this himself:
//   node tools/set-demo-password.mjs
// With no email given, it reads the demo email from app-store/REVIEW-NOTES.local.md (git-ignored).
// The password is typed at a hidden prompt and sent straight to Supabase over HTTPS.
// It is never printed, logged or saved to a file.
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import readline from 'node:readline';

const REF = 'wtwsgpeluvzedixeaarl';
const NOTES = new URL('../app-store/REVIEW-NOTES.local.md', import.meta.url);

function demoEmailFromNotes() {
  if (!existsSync(NOTES)) return null;
  const m = readFileSync(NOTES, 'utf8').match(/review-[0-9a-f]+@drinkpicks\.invalid/);
  return m ? m[0] : null;
}

const EMAIL = process.argv[2] || demoEmailFromNotes();
if (!EMAIL) {
  console.error('Could not find the demo email in app-store/REVIEW-NOTES.local.md. Nothing changed.');
  process.exit(1);
}

function hidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => {
      if (s.includes(question)) process.stdout.write(s);
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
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

const pw = await hidden(`New password for ${EMAIL} (hidden, 12+ characters): `);
const again = await hidden('Type it again: ');
if (pw !== again) throw new Error('The two passwords do not match. Nothing changed.');
if (pw.length < 12) throw new Error('Use at least 12 characters. Nothing changed.');

const r = await fetch(`https://${REF}.supabase.co/auth/v1/admin/users/${user.id}`, { method: 'PUT', headers: H, body: JSON.stringify({ password: pw }) });
console.log(r.ok ? `Done. Password set for ${EMAIL}. Put it in App Store Connect, App Review Information.` : `Failed (${r.status}). Nothing changed.`);
