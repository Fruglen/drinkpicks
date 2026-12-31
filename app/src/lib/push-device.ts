// This phone's push token, saved with the signed-in account, so public party alerts can reach it.
// Never asks for permission here: see offerPush.
import { currentPushToken } from './push';
import { supabase } from './supabase';

/** Save this phone for the signed-in person. Quietly does nothing when signed out or notifications are off. */
export async function savePushDevice(token?: string | null): Promise<void> {
  try {
    const sb = supabase();
    if (!sb || !(await sb.auth.getSession()).data.session) return;
    const t = token ?? (await currentPushToken());
    if (t) await sb.rpc('save_push_device', { p_token: t });
  } catch {
    // Next app start tries again.
  }
}

/** Before signing out: this phone stops getting that account's alerts. Never holds up the sign-out for long. */
export async function forgetPushDevice(): Promise<void> {
  try {
    const sb = supabase();
    const t = sb && (await currentPushToken());
    if (!sb || !t) return;
    await Promise.race([sb.rpc('forget_push_device', { p_token: t }), new Promise((r) => setTimeout(r, 3000))]);
  } catch {
    // Offline: the next person to sign in on this phone takes the token over.
  }
}
