// Crash reports: when the app hits an error it could not handle, a short report goes to our own
// Supabase table (public.crash_report). Message, stack, app version and iOS version only.
// No bar contents, names or emails. Follows Settings > Share usage and crash stats.
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { isAnalyticsOn } from './analytics';
import { supabase } from './supabase';

let lastSent = '';

export async function reportCrash(error: unknown, fatal = false): Promise<void> {
  try {
    if (!(await isAnalyticsOn())) return;
    const sb = supabase();
    if (!sb) return;
    const e = error instanceof Error ? error : new Error(String(error));
    const message = (e.message || 'Unknown error').slice(0, 2000);
    // The same error over and over is sent once.
    if (message === lastSent) return;
    lastSent = message;
    await sb.from('crash_report').insert({
      message,
      stack: e.stack?.slice(0, 8000) ?? null,
      fatal,
      app_version: Constants.expoConfig?.version ?? null,
      os: `${Platform.OS} ${String(Platform.Version)}`.slice(0, 30),
    });
  } catch {
    // never let crash reporting crash the app
  }
}

type Handler = (error: unknown, isFatal?: boolean) => void;
let installed = false;

/** Catch errors React does not, report them, then let the normal handler run. */
export function installCrashHandler(): void {
  const eu = (globalThis as { ErrorUtils?: { getGlobalHandler: () => Handler; setGlobalHandler: (h: Handler) => void } }).ErrorUtils;
  if (installed || !eu) return;
  installed = true;
  const previous = eu.getGlobalHandler();
  eu.setGlobalHandler((error, isFatal) => {
    void reportCrash(error, !!isFatal);
    previous(error, isFatal);
  });
}

export async function sendFeedback(message: string, replyTo: string | null): Promise<boolean> {
  const sb = supabase();
  if (!sb) return false;
  const { error } = await sb.from('feedback').insert({
    message: message.trim().slice(0, 2000),
    reply_to: replyTo?.trim().slice(0, 200) || null,
    app_version: Constants.expoConfig?.version ?? null,
  });
  return !error;
}
