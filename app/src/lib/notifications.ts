// Local notification for the weekend bar check. No server, no push token.
// We schedule only the next reminder, and reschedule after every bar change,
// so a reminder is skipped when the bar was updated in the last 3 days.
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import type { Db } from '@/data/db';
import * as repo from '@/data/repos';
import { nextReminderAt, REMINDER_BODY, REMINDER_ID } from './reminder';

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
    content: { title: 'Drinkpicks', body: REMINDER_BODY, data: { url: '/weekend-check' }, sound: false },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date },
  });
  return date;
}

/** Tapping the reminder opens the Weekend bar check. */
export function useReminderRouting(enabled: boolean) {
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!enabled || !response) return;
    const url = response.notification.request.content.data?.url;
    if (url === '/weekend-check') {
      router.push('/weekend-check');
      Notifications.clearLastNotificationResponse();
    }
  }, [enabled, response]);
}
