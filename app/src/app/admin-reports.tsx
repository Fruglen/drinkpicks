import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { EmptyShelf } from '@/design/components/Empty';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { amIAdmin, openReports, REPORT_REASONS, resolveReport, type OpenReport } from '@/lib/community';
import { plural, shortDate, time } from '@/lib/format';

const reasonLabel = (id: string) => REPORT_REASONS.find((r) => r.id === id)?.label ?? id;

/**
 * Review reports. Only the app owner's account can open this (the server checks every call).
 * Apple asks that reports are acted on within 24 hours (Guideline 1.2).
 */
const KIND_LABEL = { user: 'Host', list: 'Shared list', invite: 'Party invite', guest: 'Guest on an invite' } as const;

export default function AdminReports() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [rows, setRows] = useState<OpenReport[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setRows(await openReports());
    } catch {
      setError('Could not load reports. Check your connection.');
    }
  }, []);

  useEffect(() => {
    amIAdmin().then((ok) => {
      setAllowed(ok);
      if (ok) void load();
    });
  }, [load]);

  async function act(r: OpenReport, action: 'hide' | 'dismiss') {
    setBusy(`${r.target_id}:${action}`);
    try {
      await resolveReport(r, action);
      setRows((cur) => (cur ?? []).filter((x) => !(x.target_id === r.target_id && x.target_kind === r.target_kind)));
      toast(action === 'hide' ? 'Hidden. Reports closed.' : 'Dismissed. Reports closed.');
    } catch {
      toast('Could not save that. Try again.', 'warn');
    } finally {
      setBusy(null);
    }
  }

  function confirmHide(r: OpenReport) {
    const body =
      r.target_kind === 'invite'
        ? `This turns off the link to "${r.title}". Guests see that the invite is closed.`
        : r.target_kind === 'guest'
          ? `This blocks ${r.title.replace(/^Guest: /, '')} from the invite. They can't answer again from that phone.`
          : `This hides ${r.target_kind === 'user' ? `every public list by ${r.host_name || 'this host'}` : `"${r.title}"`} from everyone. The host can still see it in their app.`;
    Alert.alert('Hide this?', body, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Hide', style: 'destructive', onPress: () => void act(r, 'hide') },
    ]);
  }

  if (allowed === false) {
    return (
      <Screen footer={<Button label="Back to Settings" onPress={() => router.back()} />}>
        <BackLink label="Settings" />
        <Text variant="title" accessibilityRole="header">Review reports</Text>
        <Text variant="secondary">Only the Drinkpicks team can open this page.</Text>
      </Screen>
    );
  }

  return (
    <Screen>
      <BackLink label="Settings" />
      <Text variant="title" accessibilityRole="header">Review reports</Text>
      <Text variant="secondary">Check these every day. Hide takes the content down for everyone. Dismiss means it is fine and shows it again if reports had hidden it.</Text>
      <Button small kind="secondary" icon="clock" label="Refresh" onPress={load} />

      {error ? <Text variant="secondary" style={{ color: colors.wineRose }}>{error}</Text> : null}
      {allowed === null || (rows === null && !error) ? <ActivityIndicator color={colors.brass} /> : null}
      {rows && !rows.length ? <EmptyShelf icon="check" title="No open reports" body="Nothing to review. Check again tomorrow." /> : null}

      {(rows ?? []).map((r) => (
        <Card key={`${r.target_kind}:${r.target_id}`}>
          <View style={{ gap: 4 }}>
            <Text variant="h3">{r.title}</Text>
            <Text variant="caption">
              {[KIND_LABEL[r.target_kind], r.host_name ? `by ${r.host_name}` : null, r.hidden ? 'Hidden now' : 'Showing now'].filter(Boolean).join(' · ')}
            </Text>
            <Text variant="body" style={{ color: colors.wineRose }}>
              {plural(r.reports, 'report')}: {r.reasons.map(reasonLabel).join(', ')}
            </Text>
            <Text variant="caption">First report {shortDate(r.first_at)}, {time(r.first_at)}</Text>
            {r.preview ? <Text variant="secondary" numberOfLines={3}>Drinks: {r.preview}</Text> : null}
            {r.notes.map((n, i) => (
              <Text key={i} variant="secondary">&quot;{n}&quot;</Text>
            ))}
          </View>
          <View style={styles.row}>
            <Button small kind="danger" icon="lock" label="Hide" onPress={() => confirmHide(r)} loading={busy === `${r.target_id}:hide`} disabled={!!busy} style={{ flex: 1 }} />
            <Button small kind="secondary" icon="check" label="Dismiss" onPress={() => act(r, 'dismiss')} loading={busy === `${r.target_id}:dismiss`} disabled={!!busy} style={{ flex: 1 }} />
          </View>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, marginTop: 10 },
});
