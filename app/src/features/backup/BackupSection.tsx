import { useState } from 'react';
import { Alert } from 'react-native';
import { Group, InfoRow } from '@/design/components/Rows';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { ToggleRow } from '@/design/components/Toggle';
import { colors } from '@/design/tokens';
import { backupInfo, backupNow, isBackupOn, lastBackupAt, restoreBackup, setBackupOn } from '@/lib/backup';
import { plural, shortDate, time } from '@/lib/format';
import { useStore } from '@/state/store';
import { useQuery } from '@/state/useQuery';

/** Settings rows for cloud backup. Shown only when signed in. */
export function BackupSection() {
  const mutate = useStore((s) => s.mutate);
  const [busy, setBusy] = useState(false);
  const state = useQuery(async (db) => ({ on: await isBackupOn(db), at: await lastBackupAt(db) }), []);
  const on = state?.on ?? true;
  const at = state?.at || null;

  async function toggle(v: boolean) {
    if (v) {
      setBusy(true);
      await mutate((db) => setBackupOn(db, true)).catch(() => toast('Could not back up. Check your connection.', 'warn'));
      setBusy(false);
      return;
    }
    Alert.alert('Turn off backup?', 'We delete the copy of your bar from your account. Your bar stays on this phone.', [
      { text: 'Keep it on', style: 'cancel' },
      {
        text: 'Turn off',
        style: 'destructive',
        onPress: async () => {
          await mutate((db) => setBackupOn(db, false)).then(() => toast('Backup off. The copy is deleted.')).catch(() => toast('Could not turn it off. Try again.', 'warn'));
        },
      },
    ]);
  }

  async function now() {
    setBusy(true);
    try {
      await mutate((db) => backupNow(db));
      toast('Backed up');
    } catch {
      toast('Could not back up. Check your connection.', 'warn');
    } finally {
      setBusy(false);
    }
  }

  async function restore() {
    const info = await backupInfo().catch(() => null);
    if (!info) {
      toast('No backup on your account yet.');
      return;
    }
    Alert.alert(
      'Restore from backup?',
      `Your backup from ${shortDate(info.updatedAt)} has ${plural(info.bottles, 'bottle')}. It replaces the bar, parties and friends on this phone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore',
          style: 'destructive',
          onPress: async () => {
            try {
              const n = await mutate((db) => restoreBackup(db));
              toast(`Restored. ${plural(n, 'bottle')}.`);
            } catch {
              toast('Could not restore. Try again.', 'warn');
            }
          },
        },
      ],
    );
  }

  return (
    <>
      <Group>
        <ToggleRow label="Back up my bar" value={on} onChange={toggle} hint="Saves your bar, parties and friends to your account. Only you can see it." last={!on} />
        {on ? <InfoRow label={busy ? 'Backing up…' : 'Back up now'} value={at ? `Last: ${shortDate(at)}, ${time(at)}` : 'Not yet'} onPress={busy ? undefined : now} /> : null}
        {on ? <InfoRow label="Restore from backup" valueColor={colors.brass} onPress={restore} last /> : null}
      </Group>
      <Text variant="caption">Bottle photos you took stay on this phone and are not in the backup.</Text>
    </>
  );
}
