import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { track } from '@/lib/analytics';
import { answerRequest, hostRequests, joinProblem, type JoinRequest } from '@/lib/community';

/**
 * Host only, on a public party: people who asked to come, with the drinks each said they'd bring.
 * The host accepts or declines. Accepted people see the date and place; declining someone also
 * frees the drinks they said they'd bring.
 */
export function JoinRequests({ remoteId }: { remoteId: string }) {
  const [rows, setRows] = useState<JoinRequest[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    hostRequests(remoteId).then(setRows).catch(() => setRows(null));
  }, [remoteId]);
  useEffect(load, [load]);

  async function answer(r: JoinRequest, accept: boolean) {
    setBusy(r.id);
    try {
      await answerRequest(r.id, accept);
      track('party_join_answered', { accept });
      toast(accept ? `${r.name} can see the date and place now` : `Declined ${r.name}`);
      load();
    } catch (e) {
      toast(joinProblem(e), 'warn');
    } finally {
      setBusy(null);
    }
  }

  if (!rows) return null;
  const pending = rows.filter((r) => r.status === 'pending').length;
  return (
    <Card>
      <Text variant="h3">People who asked to come</Text>
      <Text variant="secondary">
        {rows.length ? `${pending} waiting for you. Only people you accept see the date and place.` : 'Nobody yet. People who open your public list can ask to come and say which drink they will bring.'}
      </Text>
      {rows.map((r) => (
        <View key={r.id} style={styles.row}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="body">{r.name}</Text>
            <Text variant="caption">
              {r.brings.length ? `Brings ${r.brings.map((b) => `${b.qty} ${b.drink}`).join(', ')}` : 'Not bringing a drink yet'}
              {r.status === 'pending' ? '' : r.status === 'accepted' ? ' · Accepted' : ' · Declined'}
            </Text>
          </View>
          {r.status === 'pending' ? (
            <View style={styles.buttons}>
              <Button small label="Accept" onPress={() => answer(r, true)} loading={busy === r.id} accessibilityLabel={`Accept ${r.name}`} />
              <Button small kind="secondary" label="Decline" onPress={() => answer(r, false)} disabled={busy === r.id} accessibilityLabel={`Decline ${r.name}`} />
            </View>
          ) : r.status === 'accepted' ? (
            <Button small kind="ghost" label="Remove" onPress={() => answer(r, false)} loading={busy === r.id} accessibilityLabel={`Remove ${r.name} from the party`} />
          ) : null}
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  buttons: { flexDirection: 'row', gap: 6 },
});
