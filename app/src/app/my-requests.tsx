import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { EmptyShelf } from '@/design/components/Empty';
import { Press } from '@/design/components/Press';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { colors } from '@/design/tokens';
import { myRequests, NeedsAccount, type MyRequest } from '@/lib/community';
import { dayDate, time } from '@/lib/format';
import { kindLabel } from '@/lib/party-kinds';

const STATUS: Record<MyRequest['status'], string> = { pending: 'Waiting for the host', accepted: 'You are in', declined: 'Not accepted this time' };

/** Public parties I asked to come to, with what I said I'd bring. Date and place once the host accepts. */
export default function MyRequests() {
  const [rows, setRows] = useState<MyRequest[] | null>(null);
  const [error, setError] = useState<'offline' | 'account' | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setRows(await myRequests());
    } catch (e) {
      setError(e instanceof NeedsAccount ? 'account' : 'offline');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  return (
    <Screen>
      <BackLink label="Crowd lists" />
      <Text variant="title" accessibilityRole="header">Parties I asked to join</Text>
      {error === 'account' ? <Button small label="Sign in" onPress={() => router.push('/sign-in')} /> : null}
      {error === 'offline' ? (
        <>
          <Text variant="secondary">Could not load your requests. Check your connection.</Text>
          <Button small kind="secondary" label="Try again" onPress={load} />
        </>
      ) : null}
      {rows === null && !error ? <ActivityIndicator color={colors.brass} /> : null}
      {rows && !rows.length ? <EmptyShelf icon="glass" title="No requests yet" body="Open an upcoming party in Crowd lists to ask to come and bring a drink." /> : null}
      {rows?.map((r) => (
        <Press key={r.id} onPress={() => router.push({ pathname: '/public-party/[id]', params: { id: r.id } })} accessibilityLabel={`${r.title}. ${STATUS[r.status]}`}>
          <Card>
            <Text variant="h3">{r.title}</Text>
            <Text variant="caption">{[kindLabel(r.kind, r.kind_label), r.host_name ? `by ${r.host_name}` : null].filter(Boolean).join(' · ')}</Text>
            <Text variant="body" style={{ color: r.status === 'accepted' ? colors.brass : undefined }}>{r.upcoming ? STATUS[r.status] : 'This party is over'}</Text>
            {r.status === 'accepted' && r.party_date ? <Text variant="secondary">{dayDate(r.party_date)} at {time(r.party_date)}{r.place ? ` · ${r.place}` : ''}</Text> : null}
            {r.brings.length ? <Text variant="secondary">You bring: {r.brings.map((b) => `${b.qty} ${b.drink}`).join(', ')}</Text> : null}
          </Card>
        </Press>
      ))}
    </Screen>
  );
}
