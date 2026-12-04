import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import * as repo from '@/data/repos';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Field } from '@/design/components/Field';
import { SectionTitle } from '@/design/components/Rows';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { colors } from '@/design/tokens';
import { track } from '@/lib/analytics';
import { isSignedIn, NeedsAccount, trending } from '@/lib/community';
import { useStore } from '@/state/store';

type Data = Awaited<ReturnType<typeof trending>>;

/** Drinks trending at parties in your city this week, and hosts whose public lists get copied most. */
export default function Trending() {
  const profile = useStore((s) => s.profile);
  const mutate = useStore((s) => s.mutate);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [city, setCity] = useState(profile?.city ?? '');
  const [data, setData] = useState<Data | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (c: string) => {
    if (!c.trim()) return;
    setBusy(true);
    setError(null);
    try {
      setData(await trending(c.trim()));
      track('trending_viewed');
    } catch (e) {
      if (e instanceof NeedsAccount) setSignedIn(false);
      else setError('Could not load. Check your connection.');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    isSignedIn().then((ok) => {
      setSignedIn(ok);
      if (ok && profile?.city) void load(profile.city);
    });
  }, [load, profile?.city]);

  const go = async () => {
    await mutate((db) => repo.updateProfile(db, { city: city.trim() || null }));
    void load(city);
  };

  if (signedIn === false) {
    return (
      <Screen footer={<Button label="Sign in or create an account" onPress={() => router.push('/sign-in')} />}>
        <BackLink label="Parties" />
        <Text variant="title" accessibilityRole="header">Trending near you</Text>
        <Text variant="secondary">See which drinks parties in your city picked this week. Sign in to see it.</Text>
      </Screen>
    );
  }

  return (
    <Screen>
      <BackLink label="Parties" />
      <Text variant="title" accessibilityRole="header">Trending near you</Text>
      <Text variant="secondary">What parties in your city planned, voted for and rated in the last 7 days. Counted without names.</Text>
      <View style={styles.row}>
        <Field label="Your city" value={city} onChangeText={setCity} placeholder="Houston" maxLength={60} style={{ flex: 1 }} onSubmitEditing={go} returnKeyType="search" />
      </View>
      <Button small kind="secondary" label="Show my city" onPress={go} disabled={!city.trim()} loading={busy} />

      {error ? <Text variant="secondary" style={{ color: colors.wineRose }}>{error}</Text> : null}
      {busy && !data ? <ActivityIndicator color={colors.brass} /> : null}

      {data ? (
        <>
          <SectionTitle title="Drinks this week" />
          {data.drinks.length ? (
            <Card>
              {data.drinks.map((d, i) => (
                <View key={d.drink} style={styles.line}>
                  <Text variant="h3" style={styles.rank}>{i + 1}</Text>
                  <Text variant="body" style={{ flex: 1 }}>{d.drink}</Text>
                  {d.avg_stars ? <Text variant="caption">{d.avg_stars}★</Text> : null}
                </View>
              ))}
            </Card>
          ) : (
            <Text variant="secondary">Not enough parties in this city yet. A drink shows once 3 or more picks include it.</Text>
          )}

          <SectionTitle title="Top hosts" />
          {data.hosts.length ? (
            <Card>
              {data.hosts.map((h, i) => (
                <View key={`${h.host_name}-${i}`} style={styles.line}>
                  <Text variant="h3" style={styles.rank}>{i + 1}</Text>
                  <Text variant="body" style={{ flex: 1 }}>{h.host_name}</Text>
                  <Text variant="caption">{h.copies} copies</Text>
                </View>
              ))}
            </Card>
          ) : (
            <Text variant="secondary">No public lists copied in this city in the last 30 days.</Text>
          )}
          <Button small kind="ghost" label="Browse crowd lists" onPress={() => router.push('/lists')} />
        </>
      ) : null}
      <Text variant="caption" style={styles.center}>Trending shows what people chose, not ads. Please drink responsibly.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-end' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  rank: { width: 22, color: colors.brass },
  center: { textAlign: 'center' },
});
