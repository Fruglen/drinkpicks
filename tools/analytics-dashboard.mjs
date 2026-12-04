#!/usr/bin/env node
// Drinkpicks usage dashboard: bar use versus party use.
// Run:  node tools/analytics-dashboard.mjs        (last 28 days)
//       node tools/analytics-dashboard.mjs 90     (last 90 days)
// It uses your Supabase CLI sign-in (macOS keychain) to read the summary, writes
// tools/out/analytics.html (git-ignored) and opens it. No personal data is in the numbers.
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REF = 'wtwsgpeluvzedixeaarl';
const days = Math.min(365, Math.max(1, Number(process.argv[2]) || 28));

function token() {
  let t;
  try {
    t = execSync('security find-generic-password -s "Supabase CLI" -w', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    console.error('Not signed in to the Supabase CLI. Run: supabase login');
    process.exit(1);
  }
  return t.startsWith('go-keyring-base64:') ? Buffer.from(t.slice(18), 'base64').toString() : t;
}

const res = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ query: `select private.analytics_summary(${days}) as s` }),
});
if (!res.ok) {
  console.error('Supabase said', res.status, (await res.text()).slice(0, 300));
  process.exit(1);
}
const s = (await res.json())[0].s;

const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const SEG = { both: 'Bar and parties', bar_only: 'Bar only', party_only: 'Parties only', browsing_only: 'Just looked around' };
const segs = s.segments ?? [];
const total = segs.reduce((a, x) => a + Number(x.installs), 0) || 1;
const weeks = s.area_by_week ?? [];
const maxW = Math.max(1, ...weeks.map((w) => Math.max(w.bar_users, w.party_users)));
const features = s.features ?? [];
const maxF = Math.max(1, ...features.map((f) => f.times));

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Drinkpicks usage</title>
<style>
  :root { --bar: #3b6fb6; --party: #c2410c; --pro: #6d28d9; --ink: #1f2328; --muted: #57606a; --line: #d0d7de; }
  body { font: 16px/1.5 -apple-system, system-ui, sans-serif; color: var(--ink); max-width: 960px; margin: 32px auto; padding: 0 20px; }
  h1 { margin: 0 0 4px; } h2 { margin-top: 36px; font-size: 20px; }
  .muted { color: var(--muted); }
  .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin-top: 16px; }
  .tile { border: 1px solid var(--line); border-radius: 10px; padding: 14px; }
  .tile b { display: block; font-size: 28px; }
  table { border-collapse: collapse; width: 100%; } td, th { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--line); }
  th { font-weight: 600; } td.n { text-align: right; font-variant-numeric: tabular-nums; }
  .bar { height: 14px; border-radius: 3px; display: inline-block; vertical-align: middle; }
  .legend span { margin-right: 16px; } .dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; margin-right: 6px; }
  .week { display: grid; grid-template-columns: 110px 1fr; gap: 8px; align-items: center; margin: 4px 0; }
</style></head><body>
<h1>Drinkpicks usage</h1>
<div class="muted">Last ${esc(s.days)} days · made ${esc(new Date(s.generated_at).toLocaleString())} · counts are app installs, not people</div>

<div class="tiles">
  <div class="tile"><span class="muted">Active installs</span><b>${esc(s.installs)}</b></div>
  <div class="tile"><span class="muted">Events</span><b>${esc(s.events)}</b></div>
  ${segs.map((x) => `<div class="tile"><span class="muted">${esc(SEG[x.segment] ?? x.segment)}</span><b>${Math.round((100 * x.installs) / total)}%</b><span class="muted">${esc(x.installs)} installs</span></div>`).join('')}
</div>

<h2>Do people come back for their bar or for parties?</h2>
<table><tr><th>Group</th><th class="n">Installs</th><th class="n">Days active</th><th class="n">Bar days</th><th class="n">Party days</th><th class="n">Came back after 7+ days</th></tr>
${segs.map((x) => `<tr><td>${esc(SEG[x.segment] ?? x.segment)}</td><td class="n">${esc(x.installs)}</td><td class="n">${esc(x.avg_active_days)}</td><td class="n">${esc(x.avg_bar_days)}</td><td class="n">${esc(x.avg_party_days)}</td><td class="n">${esc(x.came_back_after_7_days_pct)}%</td></tr>`).join('')}
</table>
<p class="muted">"Bar days" are days someone opened their bar, added, scanned or restocked a bottle. "Party days" are days they planned, joined, claimed, voted, rated or shared a party.</p>

<h2>Bar users and party users each week</h2>
<div class="legend"><span><i class="dot" style="background:var(--bar)"></i>Bar</span><span><i class="dot" style="background:var(--party)"></i>Parties</span></div>
${weeks.map((w) => `<div class="week"><span class="muted">Week of ${esc(w.week)}</span><div>
  <div><span class="bar" style="background:var(--bar);width:${(80 * w.bar_users) / maxW}%"></span> ${esc(w.bar_users)}</div>
  <div><span class="bar" style="background:var(--party);width:${(80 * w.party_users) / maxW}%"></span> ${esc(w.party_users)}</div></div></div>`).join('') || '<p class="muted">No data yet.</p>'}

<h2>Features used most</h2>
<table><tr><th>Action</th><th>Part</th><th class="n">Times</th><th class="n">Installs</th><th></th></tr>
${features.map((f) => `<tr><td>${esc(f.name.replace(/_/g, ' '))}</td><td>${esc(f.area)}</td><td class="n">${esc(f.times)}</td><td class="n">${esc(f.installs)}</td>
<td style="width:35%"><span class="bar" style="background:var(--${f.area === 'bar' ? 'bar' : f.area === 'pro' ? 'pro' : 'party'});width:${(100 * f.times) / maxF}%"></span></td></tr>`).join('') || '<tr><td colspan="5" class="muted">No data yet.</td></tr>'}
</table>

<h2>Top screens</h2>
<table><tr><th>Screen</th><th class="n">Views</th><th class="n">Installs</th></tr>
${(s.screens ?? []).map((x) => `<tr><td>${esc(x.screen)}</td><td class="n">${esc(x.views)}</td><td class="n">${esc(x.installs)}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">No data yet.</td></tr>'}
</table>
</body></html>`;

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'out');
fs.mkdirSync(out, { recursive: true });
const file = path.join(out, 'analytics.html');
fs.writeFileSync(file, html);
console.log('Dashboard written to', file);
try {
  if (!process.env.NO_OPEN) execSync(`open "${file}"`);
} catch {
  // not on a Mac: open the file yourself
}
