// Push from our server, free: the phone's Apple device token goes to Supabase, and the edge functions send
// straight to Apple. No Expo account. We only ask for permission at a moment the person sees why:
// a host sending an invite, a guest answering, or someone turning on the weekend bar check.
import * as Notifications from 'expo-notifications';
import { Alert, Platform } from 'react-native';
import { askReminderPermission } from './notifications';

/** "apns:prod:<hex>" in TestFlight and App Store builds, "apns:dev:<hex>" in debug builds. */
export function pushTokenFrom(type: string, data: unknown, dev: boolean): string | null {
  if (type !== 'ios' || typeof data !== 'string' || !/^[0-9a-f]{64,200}$/i.test(data)) return null;
  return `apns:${dev ? 'dev' : 'prod'}:${data.toLowerCase()}`;
}

/** This phone's push token if notifications are already allowed. Never shows a prompt. */
export async function currentPushToken(): Promise<string | null> {
  if (Platform.OS !== 'ios') return null;
  try {
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return null;
    const t = await Notifications.getDevicePushTokenAsync();
    return pushTokenFrom(t.type, t.data, __DEV__);
  } catch {
    return null; // Simulator or no network: no remote push, local reminders still work.
  }
}

/** Asks for permission (only call right after the person did something that makes the reason clear). */
export async function enablePush(): Promise<string | null> {
  if (Platform.OS !== 'ios') return null;
  if (!(await askReminderPermission())) return null;
  return currentPushToken();
}

export type PushPermission = 'granted' | 'undetermined' | 'denied';

/** Whether we may ask (undetermined), already can (granted), or iOS said no (denied: only Settings can change it). */
export async function pushPermission(): Promise<PushPermission> {
  if (Platform.OS !== 'ios') return 'denied';
  const p = await Notifications.getPermissionsAsync();
  if (p.granted) return 'granted';
  return p.canAskAgain ? 'undetermined' : 'denied';
}

/**
 * The soft ask: our own short explanation first, then iOS's one-time prompt only if they tap Turn on.
 * Already allowed: returns the token with no prompt. iOS said no before: returns null, no prompt.
 */
export async function offerPush(title: string, message: string): Promise<string | null> {
  const state = await pushPermission();
  if (state === 'denied') return null;
  if (state === 'granted') return currentPushToken();
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: 'Not now', style: 'cancel', onPress: () => resolve(null) },
        { text: 'Turn on', onPress: () => enablePush().then(resolve, () => resolve(null)) },
      ],
      { cancelable: true, onDismiss: () => resolve(null) },
    );
  });
}
