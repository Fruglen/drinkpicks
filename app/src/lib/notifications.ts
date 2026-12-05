// Local notification for the weekend bar check. No server, no push token.
// We schedule only the next reminder, and reschedule after every bar change,
// so a reminder is skipped when the bar was updated in the last 3 days.
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import type { Db } from '@/data/db';
import * as repo from '@/data/repos';
import { holidayReminders } from './bar-insights';
import { claimReminderAt, nextRecapAt, nextReminderAt, REMINDER_ID, rsvpNudgeAt, weekendBody } from './reminder';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

/** Ask for permission. Call only when the user turns the reminder on. */
export async function askReminderPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const asked = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: false, allowBadge: false } });
  return asked.granted;
}

/** Cancel and re-create the one pending reminder. Never asks for permission. */
export async function rescheduleWeekendReminder(db: Db, now = new Date()): Promise<Date | null> {
  await Notifications.cancelScheduledNotificationAsync(REMINDER_ID).catch(() => {});
  const profile = await repo.getProfile(db);
  if (!profile.weekendCheckOn) return null;
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) return null;
  const date = nextReminderAt(now, profile.weekendCheckDay, profile.weekendCheckTime, await repo.lastBarUpdate(db));
  await Notifications.scheduleNotificationAsync({
    identifier: REMINDER_ID,
    content: { title: 'Weekend bar check', body: weekendBody(await repo.listBar(db)), data: { url: '/weekend-check' }, sound: false },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date },
  });
  return date;
}

/** Tapping a notification opens the right screen: the Weekend bar check, an invite, or Who's coming. */
export function useReminderRouting(enabled: boolean) {
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!enabled || !response) return;
    const data = response.notification.request.content.data as { url?: unknown; body?: { url?: unknown } } | undefined;
    const url = data?.url ?? data?.body?.url;
    if (typeof url === 'string' && (/^\/party\/[A-Za-z0-9_-]{1,64}\/invite\/guests$/.test(url) || url === '/parties')) {
      router.push(url as '/parties');
      Notifications.clearLastNotificationResponse();
    } else if (url === '/weekend-check' || url === '/party/new' || url === '/bar-stats') {
      router.push(url);
      Notifications.clearLastNotificationResponse();
    } else if (typeof url === 'string' && /^\/invite\/[0-9a-f]{32}$/.test(url)) {
      // Going / Maybe / Can't on the reminder open the invite with that answer ready to send.
      const act = response.actionIdentifier;
      const answer = act === 'going' || act === 'maybe' || act === 'cant' ? act : undefined;
      router.push({ pathname: '/invite/[token]', params: { token: url.slice(8), ...(answer ? { answer } : {}) } });
      Notifications.clearLastNotificationResponse();
    }
  }, [enabled, response]);
}

const claimId = (token: string) => `claim-${token}`;
export const CLAIM_REMINDERS_KEY = 'claim_reminders_off';

/** Party reminders (Friday bottle pickup) are on unless the person turned them off in Settings. */
export async function claimRemindersOn(): Promise<boolean> {
  const { default: Storage } = await import('expo-sqlite/kv-store');
  return (await Storage.getItem(CLAIM_REMINDERS_KEY)) !== '1';
}

export async function setClaimRemindersOn(on: boolean): Promise<void> {
  const { default: Storage } = await import('expo-sqlite/kv-store');
  await Storage.setItem(CLAIM_REMINDERS_KEY, on ? '0' : '1');
  if (!on) {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(all.filter((n) => n.identifier.startsWith('claim-') || n.identifier.startsWith('holiday-') || n.identifier.startsWith('rsvp-')).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
  }
}

/**
 * A week before the Super Bowl, the Fourth of July and New Year's Eve, at 6 PM: a nudge to plan the party.
 * Part of "Party reminders" in Settings. Never asks for permission; only runs once notifications are allowed.
 */
export async function scheduleHolidayReminders(now = new Date()): Promise<number> {
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted || !(await claimRemindersOn())) return 0;
  const queued = new Set((await Notifications.getAllScheduledNotificationsAsync()).map((n) => n.identifier));
  let added = 0;
  for (const { holiday, at } of holidayReminders(now)) {
    const id = `holiday-${holiday.id}-${at.getFullYear()}`;
    if (queued.has(id)) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: id,
      content: { title: holiday.name, body: holiday.line, data: { url: '/party/new' }, sound: false },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
    });
    added++;
  }
  return added;
}

/** Once a month: "Your November bar recap". Opens Bar stats. Keeps one queued. */
export async function scheduleMonthlyRecap(now = new Date()): Promise<boolean> {
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted || !(await claimRemindersOn())) return false;
  const at = nextRecapAt(now);
  const id = `recap-${at.getFullYear()}-${at.getMonth() + 1}`;
  const queued = await Notifications.getAllScheduledNotificationsAsync();
  if (queued.some((n) => n.identifier === id)) return false;
  const month = new Date(at.getFullYear(), at.getMonth() - 1, 1).toLocaleString('en-US', { month: 'long' });
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: { title: `Your ${month} bar recap`, body: 'What you added, new kinds and the parties you hosted. Plus your badges.', data: { url: '/bar-stats' }, sound: false },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
  });
  return true;
}

/**
 * A reminder on the Friday before the party to buy the bottles this guest claimed.
 * Asks for permission (the guest just claimed, so they know why). Replaces any earlier one for this invite.
 */
export async function scheduleClaimReminder(token: string, party: { title: string; startsAt: string }, bottles: string[], now = new Date()): Promise<Date | null> {
  await Notifications.cancelScheduledNotificationAsync(claimId(token)).catch(() => {});
  if (!bottles.length || !(await claimRemindersOn())) return null;
  const date = claimReminderAt(party.startsAt, now);
  if (!date || !(await askReminderPermission())) return null;
  const list = bottles.length > 2 ? `${bottles.slice(0, 2).join(', ')} and ${bottles.length - 2} more` : bottles.join(' and ');
  await Notifications.scheduleNotificationAsync({
    identifier: claimId(token),
    content: { title: party.title || 'Party', body: `You said you'd bring ${list}. Pick it up at Total Wine or Spec's.`, data: { url: `/invite/${token}` }, sound: false },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date },
  });
  return date;
}

export async function cancelClaimReminder(token: string): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(claimId(token)).catch(() => {});
}

const RSVP_CATEGORY = 'rsvp';
const rsvpId = (token: string) => `rsvp-${token}`;

/** The Going / Maybe / Can't buttons on the reply reminder. Each opens the app with that answer picked. */
async function ensureRsvpCategory(): Promise<void> {
  await Notifications.setNotificationCategoryAsync(RSVP_CATEGORY, [
    { identifier: 'going', buttonTitle: 'Going', options: { opensAppToForeground: true } },
    { identifier: 'maybe', buttonTitle: 'Maybe', options: { opensAppToForeground: true } },
    { identifier: 'cant', buttonTitle: "Can't make it", options: { opensAppToForeground: true } },
  ]);
}

/**
 * One reminder for a guest who opened an invite and has not answered yet. Part of "Party reminders".
 * Never asks for permission: it only runs once notifications are allowed. Replaces any earlier one.
 */
export async function scheduleRsvpNudge(token: string, party: { title: string; startsAt: string; host: string | null }, now = new Date()): Promise<Date | null> {
  await Notifications.cancelScheduledNotificationAsync(rsvpId(token)).catch(() => {});
  if (!(await claimRemindersOn())) return null;
  if (!(await Notifications.getPermissionsAsync()).granted) return null;
  const date = rsvpNudgeAt(party.startsAt, now);
  if (!date) return null;
  await ensureRsvpCategory();
  await Notifications.scheduleNotificationAsync({
    identifier: rsvpId(token),
    content: {
      title: party.title || 'Party',
      body: `${party.host || 'The host'} is still waiting on your answer. Are you coming?`,
      data: { url: `/invite/${token}` },
      categoryIdentifier: RSVP_CATEGORY,
      sound: false,
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date },
  });
  return date;
}

export async function cancelRsvpNudge(token: string): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(rsvpId(token)).catch(() => {});
}
