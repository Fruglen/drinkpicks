import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Button } from '@/design/components/Button';
import { Icon } from '@/design/components/Icon';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { deviceLabel, type DeviceSession } from '@/lib/device-label';
import { listDevices, markSeen, signOutDevice } from '@/lib/devices';
import { shortDate, time } from '@/lib/format';
import { useSession } from '@/lib/supabase';
import { useStore } from '@/state/store';

/** Every phone, iPad and browser signed in to the account, with a way to sign each one out. */
export default function Devices() {
  const session = useSession();
  const db = useStore((s) => s.db);
  const [list, setList] = useState<DeviceSession[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const d = await listDevices();
      setList(d);
      setProblem(null);
      if (db) await markSeen(db, d);
    } catch {
      setProblem('Could not load your devices. Check your connection.');
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      if (session) load();
    }, [session, load]),
  );

  function confirmSignOut(d: DeviceSession) {
    Alert.alert(`Sign out ${deviceLabel(d.userAgent)}?`, 'It needs your email and password to get back in. Its bar stays on that device.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: async () => {
          setBusy(d.id);
          try {
            await signOutDevice(d.id);
            toast('Signed out.');
            await load();
          } catch {
            toast('Could not sign it out. Try again.', 'warn');
          } finally {
            setBusy(null);
          }
        },
      },
    ]);
  }

  return (
    <Screen>
      <BackLink label="Settings" />
      <View style={{ gap: 6 }}>
        <Text variant="title" accessibilityRole="header">
          Signed-in devices
        </Text>
        <Text variant="secondary">Where your account is signed in. Don&apos;t know one? Sign it out, then change your password.</Text>
      </View>

      {!session ? (
        <Text variant="secondary">Sign in to see your devices.</Text>
      ) : problem ? (
        <>
          <Text variant="secondary">{problem}</Text>
          <Button kind="secondary" label="Try again" onPress={load} />
        </>
      ) : !list ? (
        <Text variant="secondary">Loading…</Text>
      ) : (
        <View style={{ gap: 10 }}>
          {list.map((d) => (
            <View key={d.id} style={styles.row} accessible={d.current} accessibilityLabel={d.current ? `${deviceLabel(d.userAgent)}. This phone.` : undefined}>
              <View style={styles.icon}>
                <Icon name={/Mac|Windows|Linux/.test(deviceLabel(d.userAgent)) ? 'globe' : 'lock'} size={18} color={colors.brass} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="h3" style={{ fontSize: 15 }}>
                  {deviceLabel(d.userAgent)}
                </Text>
                <Text variant="caption" style={{ color: d.current ? colors.brass : colors.mist }}>
                  {d.current ? 'This phone' : `Last used ${shortDate(d.lastUsedAt)} at ${time(d.lastUsedAt)}`}
                </Text>
                <Text variant="captionSm">Signed in {shortDate(d.createdAt)}</Text>
              </View>
              {!d.current ? <Button small kind="ghost" label="Sign out" onPress={() => confirmSignOut(d)} disabled={busy === d.id} accessibilityLabel={`Sign out ${deviceLabel(d.userAgent)}`} /> : null}
            </View>
          ))}
          {!list.length ? <Text variant="secondary">No other devices.</Text> : null}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.raised, minHeight: 64 },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.raised },
});
