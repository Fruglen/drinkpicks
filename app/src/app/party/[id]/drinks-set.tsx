import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import * as repo from '@/data/repos';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Icon } from '@/design/components/Icon';
import { BottleThumb } from '@/design/components/Bottle';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { colors } from '@/design/tokens';
import { dayDate, plural, weekday } from '@/lib/format';
import { isCovered, itemTitle } from '@/lib/party';
import { useStore } from '@/state/store';
import { useQuery } from '@/state/useQuery';

const SUB = { from_bar: 'From your bar', claimed: 'A guest is bringing it', gifted: 'Gifted', needed: 'To buy' } as const;

/**
 * "Drinks are set": the step between planning the drinks and the invite. The drink list is done,
 * so the one next step is the invite. Nothing here changes the party.
 */
export default function DrinksSet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const party = useStore((s) => s.parties.find((p) => p.id === id));
  const data = useQuery(async (db) => ({ items: await repo.listItems(db, id) }), [id]);
  const items = data?.items ?? [];
  const toBuy = items.filter((i) => !isCovered(i)).length;

  if (!party) {
    return (
      <Screen>
        <BackLink label="Party" />
        <Text variant="secondary">This party isn&apos;t here any more.</Text>
      </Screen>
    );
  }

  return (
    <Screen footer={<Button label="Make the invite" onPress={() => router.push({ pathname: '/party/[id]/invite/edit', params: { id: party.id } })} />}>
      <BackLink label="Party" />
      <View style={styles.head}>
        <View style={styles.check} accessibilityElementsHidden importantForAccessibility="no">
          <Icon name="check" size={22} color={colors.ink} strokeWidth={2.6} />
        </View>
        <Text variant="title" accessibilityRole="header">
          Drinks are set
        </Text>
        <Text variant="secondary">
          {party.title} · {dayDate(party.dateTime)}
        </Text>
      </View>

      <Card>
        {items.map((it, i) => {
          const have = isCovered(it);
          return (
            <View key={it.id} style={[styles.row, i > 0 && styles.line]} accessible accessibilityLabel={`${itemTitle(it)}. ${SUB[it.source]}. ${have ? 'Have it' : 'To buy'}.`}>
              <BottleThumb category={it.category ?? undefined} w={36} h={48} />
              <View style={{ flex: 1 }}>
                <Text variant="h3" numberOfLines={1}>
                  {itemTitle(it)}
                </Text>
                <Text variant="caption">{SUB[it.source]}</Text>
              </View>
              <View style={[styles.tag, { borderColor: have ? colors.sage : colors.wineRose }]}>
                <Text variant="captionSm" style={{ color: have ? colors.sage : colors.wineRose }}>
                  {have ? 'Have' : 'Buy'}
                </Text>
              </View>
            </View>
          );
        })}
        {!items.length ? <Text variant="secondary">No drinks on the list yet. You can still make the invite.</Text> : null}
      </Card>
      {toBuy ? (
        <Text variant="caption">
          {plural(toBuy, 'drink')} to buy before {weekday(party.dateTime)}. Guests can vote on the list once they&apos;re invited.
        </Text>
      ) : null}

      <Card tinted>
        <Text variant="overline">Next step</Text>
        <Text variant="h2">Invite your guests</Text>
        <Text variant="secondary">
          Your invite carries this drink list, so guests can vote and say what they&apos;ll bring. They answer in their browser. No app needed.
        </Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: 6, alignItems: 'flex-start' },
  check: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.brass, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  tag: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
});
