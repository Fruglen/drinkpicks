import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';
import * as repo from '@/data/repos';
import { Card } from '@/design/components/Card';
import { ChipRow } from '@/design/components/Chip';
import { EmptyShelf } from '@/design/components/Empty';
import { Icon } from '@/design/components/Icon';
import { Press } from '@/design/components/Press';
import { Group, SectionTitle } from '@/design/components/Rows';
import { ToggleRow } from '@/design/components/Toggle';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { colors } from '@/design/tokens';
import { fonts } from '@/design/typography';
import { selectHaptic } from '@/lib/feel';
import { plural } from '@/lib/format';
import { pourLabel, scoreFor, tasters, tastingResults } from '@/lib/tasting';
import { useQuery } from '@/state/useQuery';
import { useStore } from '@/state/store';

function Stars({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  return (
    <View style={styles.stars} accessibilityRole="adjustable" accessibilityLabel={`${label}, ${value || 'no'} stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Press key={n} onPress={() => onChange(n === value ? 0 : n)} accessibilityLabel={`${n} star${n > 1 ? 's' : ''} for ${label}`} hitSlop={4} style={styles.star}>
          <Icon name="star" size={24} color={n <= value ? colors.brass : colors.line} filled={n <= value} />
        </Press>
      ))}
    </View>
  );
}

export default function TastingNight() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const party = useStore((s) => s.parties.find((p) => p.id === id));
  const mutate = useStore((s) => s.mutate);
  const version = useStore((s) => s.version);
  const data = useQuery(async (db) => ({ items: await repo.listItems(db, id), guests: await repo.listGuests(db, id), scores: await repo.listScores(db, id) }), [id, version]);
  const [blind, setBlind] = useState(false);
  const [who, setWho] = useState<string | null>(null);

  if (!party) {
    return (
      <Screen>
        <BackLink label="Parties" />
        <EmptyShelf icon="calendar" title="This party isn't here" />
      </Screen>
    );
  }

  const items = (data?.items ?? []).filter((i) => i.category !== 'Mixer' && i.category !== 'Garnish');
  const names = tasters(data?.guests ?? []);
  const taster = who && names.includes(who) ? who : names[0];
  const scores = data?.scores ?? [];
  const results = tastingResults(items, scores, blind);
  const scored = results.filter((r) => r.count > 0);

  const rate = async (itemId: string, n: number) => {
    selectHaptic();
    await mutate((db) => repo.setScore(db, party.id, itemId, taster, n));
  };

  return (
    <Screen>
      <BackLink label={party.title} />
      <View style={styles.head}>
        <Text variant="overline">Tasting night</Text>
        <Text variant="title" accessibilityRole="header">Score cards</Text>
        <Text variant="secondary">Pass the phone around. Each person gives each drink 1 to 5 stars.</Text>
      </View>

      {items.length < 2 ? (
        <EmptyShelf icon="glass" title="Add two or more drinks" body="Put the bottles you are tasting on the party's drink list first." />
      ) : (
        <>
          <Group>
            <ToggleRow label="Blind tasting" value={blind} onChange={setBlind} hint="Shows Pour 1, Pour 2 and so on, so nobody knows which bottle is which until you turn it off." last />
          </Group>

          <View style={{ gap: 10 }}>
            <SectionTitle title="Who is scoring" />
            <ChipRow options={names} value={taster} onChange={(n) => { selectHaptic(); setWho(n); }} />
          </View>

          <View style={{ gap: 10 }}>
            {items.map((it, i) => {
              const label = blind ? pourLabel(i) : it.name;
              return (
                <View key={it.id} style={styles.row}>
                  <Text variant="h3" style={{ flex: 1, fontSize: 15 }} numberOfLines={2}>{label}</Text>
                  <Stars value={scoreFor(scores, it.id, taster)} onChange={(n) => rate(it.id, n)} label={`${taster}'s score for ${label}`} />
                </View>
              );
            })}
          </View>

          <Animated.View layout={LinearTransition.duration(240)} style={{ gap: 10 }}>
            <SectionTitle title="Results" />
            {scored.length === 0 ? (
              <Card>
                <Text variant="secondary">Scores show up here as people rate the drinks.</Text>
              </Card>
            ) : (
              <Card>
                {results.map((r, i) => (
                  <View key={r.item.id} style={[styles.result, i < results.length - 1 && styles.line]} accessible accessibilityLabel={r.count ? `Number ${i + 1}: ${r.label}, ${r.average} stars from ${plural(r.count, 'score')}` : `${r.label}, no scores yet`}>
                    <Text style={styles.rank}>{r.count ? i + 1 : '–'}</Text>
                    <Text variant="bodySm" style={{ flex: 1 }} numberOfLines={1}>{r.label}</Text>
                    <Text style={styles.avg}>{r.count ? `★ ${r.average.toFixed(1)}` : ''}</Text>
                    <Text variant="captionSm" style={{ width: 64, textAlign: 'right' }}>{r.count ? plural(r.count, 'score') : ''}</Text>
                  </View>
                ))}
              </Card>
            )}
          </Animated.View>
        </>
      )}

      <Text variant="captionSm" style={{ textAlign: 'center', marginTop: 4 }}>
        Small pours are plenty for tasting. Water between drinks. Please drink responsibly.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.raised, minHeight: 56 },
  stars: { flexDirection: 'row' },
  star: { padding: 3, minHeight: 44, justifyContent: 'center' },
  result: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  line: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  rank: { fontFamily: fonts.bold, fontSize: 15, color: colors.brass, width: 18, textAlign: 'center' },
  avg: { fontFamily: fonts.semibold, fontSize: 14, color: colors.champagne },
});
