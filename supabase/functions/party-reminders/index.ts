// party-reminders: runs every hour from pg_cron (x-cron-secret header). Two reminders per party, each sent once:
//   Day before, from 10 AM in the party's time zone: the host hears which bottles are still needed
//   (or that every bottle is covered).
//   Party day, from 10 AM (or 3 hours before an earlier start): guests who said Going or Maybe get "Today".
// Pushes go straight to Apple (see _shared/invite.ts). Without the APNs key nothing is sent, and that is fine.
import { db, hostUrl, json, listNames, openBottles, pushMany, pushTo } from '../_shared/invite.ts';

const SECRET = Deno.env.get('CRON_SECRET') ?? '';
const HOUR = 3_600_000;

function same(a: string, b: string) {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  if (x.length !== y.length) return false;
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

/** Date ("2026-12-05") and hour in a time zone. */
function local(at: Date, tz: string): { day: string; hour: number } {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return { day: `${get('year')}-${get('month')}-${get('day')}`, hour: parseInt(get('hour'), 10) };
}

const nextDay = (day: string) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

const timeOf = (at: Date, tz: string) => new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(at).replace(':00', '');

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!SECRET || !same(req.headers.get('x-cron-secret') ?? '', SECRET)) return json({ error: 'Not allowed' }, 401);

  const now = new Date();
  const { data: invites } = await db
    .from('invites')
    .select('id,title,local_party_id,starts_at,time_zone,host_push_token,registry_on,day_before_sent_at,party_today_sent_at')
    .eq('status', 'active')
    .gt('starts_at', now.toISOString())
    .lt('starts_at', new Date(now.getTime() + 50 * HOUR).toISOString())
    .limit(1000);

  let dayBefore = 0;
  let today = 0;
  for (const inv of invites ?? []) {
    const tz = inv.time_zone || 'America/Chicago';
    const start = new Date(inv.starts_at);
    const n = local(now, tz);
    const s = local(start, tz);

    if (!inv.day_before_sent_at && s.day === nextDay(n.day) && n.hour >= 10) {
      let body = `Tomorrow at ${timeOf(start, tz)}.`;
      if (inv.registry_on) {
        const { listed, open } = await openBottles(inv.id);
        if (listed) body = open.length ? `Tomorrow. Still needed: ${listNames(open.map((o) => o.name))}.` : "Tomorrow. Every bottle is covered. You're set.";
      }
      await pushTo(inv.host_push_token, inv.title, body, { url: hostUrl(inv) });
      await db.from('invites').update({ day_before_sent_at: now.toISOString() }).eq('id', inv.id);
      dayBefore++;
    }

    const soon = start.getTime() - now.getTime() <= 3 * HOUR;
    if (!inv.party_today_sent_at && s.day === n.day && (n.hour >= 10 || soon)) {
      const { data: guests } = await db
        .from('invite_rsvps')
        .select('push_token')
        .eq('invite_id', inv.id)
        .eq('approval', 'approved')
        .in('answer', ['going', 'maybe'])
        .not('push_token', 'is', null)
        .limit(500);
      const { data: link } = await db.from('invites').select('share_token').eq('id', inv.id).maybeSingle();
      await pushMany((guests ?? []).map((g) => g.push_token as string), `Today: ${inv.title}`, `See you at ${timeOf(start, tz)}. Tap for the details.`, {
        url: link?.share_token ? `/invite/${link.share_token}` : '/parties',
      });
      await db.from('invites').update({ party_today_sent_at: now.toISOString() }).eq('id', inv.id);
      today++;
    }
  }
  return json({ ok: true, checked: invites?.length ?? 0, dayBefore, today });
});
