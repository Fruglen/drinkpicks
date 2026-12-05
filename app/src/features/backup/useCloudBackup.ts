import { useEffect } from 'react';
import { Alert, AppState } from 'react-native';
import { toast } from '@/design/components/Toast';
import { backupInfo, isBackupOn, maybeBackup, restoreBackup } from '@/lib/backup';
import { shortDate, plural } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { useStore } from '@/state/store';

/**
 * Backs the bar up when the app goes to the background, and right after someone signs in on a phone
 * with an empty bar, offers to put their backup back. Never restores without asking.
 */
export function useCloudBackup(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const sub = AppState.addEventListener('change', (s) => {
      const db = useStore.getState().db;
      if (s === 'background' && db) maybeBackup(db).catch(() => {});
    });
    return () => sub.remove();
  }, [on]);

  useEffect(() => {
    const sb = supabase();
    if (!on || !sb) return;
    const { data } = sb.auth.onAuthStateChange((event) => {
      if (event !== 'SIGNED_IN') return;
      // Let the sign-in screen finish first.
      setTimeout(() => {
        offerRestore().catch(() => {});
      }, 800);
    });
    return () => data.subscription.unsubscribe();
  }, [on]);
}

let asked = false;

async function offerRestore() {
  const { db, bar } = useStore.getState();
  if (!db || asked || !(await isBackupOn(db))) return;
  const info = await backupInfo();
  // Bottles of their own already here: don't offer to replace them (Settings can still restore).
  if (!info || info.bottles === 0 || bar.some((b) => !b.isSample)) {
    if (!info) maybeBackup(db).catch(() => {});
    return;
  }
  asked = true;
  Alert.alert(
    'Put your bar back?',
    `We found your backup from ${shortDate(info.updatedAt)} with ${plural(info.bottles, 'bottle')}. It brings back your bar, parties and friends.`,
    [
      { text: 'Not now', style: 'cancel' },
      {
        text: 'Restore',
        onPress: async () => {
          try {
            const n = await useStore.getState().mutate((d) => restoreBackup(d));
            toast(`Your bar is back. ${plural(n, 'bottle')}.`);
          } catch {
            toast('Could not restore. Try again from Settings.', 'warn');
          }
        },
      },
    ],
  );
}
