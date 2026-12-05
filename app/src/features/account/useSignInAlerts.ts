import { router } from 'expo-router';
import { useEffect } from 'react';
import { Alert, AppState } from 'react-native';
import { deviceLabel } from '@/lib/device-label';
import { checkNewSignIns } from '@/lib/devices';
import { shortDate, time } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { useStore } from '@/state/store';

const EVERY_MS = 6 * 3600_000;
let lastCheck = 0;

/**
 * Tells a signed-in person when their account was signed in somewhere new since this phone last looked.
 * Checks on launch and when the app comes back, at most every 6 hours.
 */
export function useSignInAlerts(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const run = () => {
      const now = Date.now();
      if (now - lastCheck < EVERY_MS) return;
      lastCheck = now;
      check().catch(() => {
        lastCheck = 0;
      });
    };
    run();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') run();
    });
    return () => sub.remove();
  }, [on]);
}

async function check() {
  const sb = supabase();
  const db = useStore.getState().db;
  if (!sb || !db) return;
  const { data } = await sb.auth.getSession();
  if (!data.session) return;
  const fresh = await checkNewSignIns(db);
  if (!fresh.length) return;
  const d = fresh[0];
  const more = fresh.length > 1 ? ` and ${fresh.length - 1} more` : '';
  Alert.alert(
    'New sign-in to your account',
    `${deviceLabel(d.userAgent)}, ${shortDate(d.createdAt)} at ${time(d.createdAt)}${more}. If this was not you, sign it out and change your password.`,
    [
      { text: 'It was me', style: 'cancel' },
      { text: 'Review devices', onPress: () => router.push('/devices') },
    ],
  );
}
