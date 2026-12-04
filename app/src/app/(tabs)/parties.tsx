import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import * as repo from '@/data/repos';
import type { Party, PartyItem } from '@/data/types';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { EmptyShelf } from '@/design/components/Empty';
import { Icon } from '@/design/components/Icon';
import { DateBlock } from '@/design/components/PartyBits';
import { Ring } from '@/design/components/Ring';
import { SectionTitle } from '@/design/components/Rows';
import { Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { colors } from '@/design/tokens';
import { fonts } from '@/design/typography';
import { dayDate, plural, shortDate } from '@/lib/format';
import { coverage, coverageLine, isPast } from '@/lib/party';
import { useNow } from '@/lib/useNow';
import { useQuery } from '@/state/useQuery';
import { useStore } from '@/state/store';

export default function PartiesTab() {
  const parties = useStore((s) => s.parties);
  const loadSamples = useStore((s) => s.loadSamples);
  const now = useNow();
  const items = useQuery(async (db) => {
    const out: Record<string, PartyItem[]> = {};
    for (const p of parties) out[p.id] = await repo.listItems(db, p.id);
    return out;
  }, [parties]);

  const upcoming = parties.filter((p) => !isPast(p, now));
  const mine = upcoming.filter((p) => p.isMine);
  const invited = upcoming.filter((p) => !p.isMine);
  const pastFriends = parties.filter((p) => isPast(p, now) && !p.isMine).reverse();
  const pastMine = parties.filter((p) => isPast(p, now) && p.isMine).reverse();
  const nothing = parties.length === 0;

  return (
    <Screen inTabs>
      <View style={styles.head}>
        <Text variant="title" accessibilityRole="header">
          Parties
        </Text>
        <Button small kind="secondary" icon="plus" label="New party" onPress={() => router.push('/party/new')} />
      </View>

      <Card tinted onPress={() => router.push('/party/plan-ai')} accessibilityLabel="Plan the drinks. Picks builds a drink list for your party.">
        <View style={styles.aiRow}>
          <View style={styles.aiIcon}>
            <Icon name="sparkles" size={22} color={colors.brass} />
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="h3">Plan the drinks</Text>
            <Text variant="caption">Tell Picks who is coming and the kind of party. Get a drink list.</Text>
          </View>
          <Icon name="chevronRight" size={18} color={colors.brass} />
        </View>
      </Card>
      <View style={styles.pair}>
        <Card onPress={() => router.push('/lists')} accessibilityLabel="Crowd lists. Copy a drink list other hosts shared." style={{ flex: 1 }}>
          <Icon name="copy" size={20} color={colors.brass} />
          <Text variant="h3">Crowd lists</Text>
          <Text variant="caption">Copy a list other hosts shared</Text>
        </Card>
        <Card onPress={() => router.push('/trending')} accessibilityLabel="Trending near you. Drinks parties in your city picked this week." style={{ flex: 1 }}>
          <Icon name="star" size={20} color={colors.brass} />
          <Text variant="h3">Trending</Text>
          <Text variant="caption">What your city picked this week</Text>
        </Card>
      </View>

      {nothing ? (
        <EmptyShelf
          icon="calendar"
          title="No parties yet"
          body="Plan one and share the drink list. Guests claim a bottle to bring."
          action="Plan a party"
          onAction={() => router.push('/party/new')}
        />
      ) : null}

      {mine.length ? <SectionTitle title={mine.length === 1 ? 'My party' : 'My parties'} /> : null}
      {mine.map((p) => (
        <MyPartyCard key={p.id} party={p} items={items?.[p.id] ?? []} />
      ))}

      {invited.length ? <SectionTitle title="I'm invited" /> : null}
      {invited.map((p) => (
        <Card key={p.id} onPress={() => router.push(`/party/${p.id}`)} accessibilityLabel={`${p.title}, ${dayDate(p.dateTime)}. Open to claim or suggest a drink.`}>
          <View style={styles.row}>
            <DateBlock iso={p.dateTime} size={48} />
            <View style={{ flex: 1 }}>
              <Text variant="h3">{p.title}</Text>
              <Text variant="caption">{dayDate(p.dateTime)} · Suggest a drink</Text>
            </View>
            <Icon name="chevronRight" size={18} color={colors.brass} />
          </View>
        </Card>
      ))}

      {pastFriends.length ? (
        <>
          <SectionTitle title="Friends' past parties" />
          <Text variant="secondary" style={{ marginTop: -10 }}>
            See what they served. Copy the list.
          </Text>
          {pastFriends.map((p) => (
            <PastRow key={p.id} party={p} count={items?.[p.id]?.length ?? 0} />
          ))}
        </>
      ) : null}

      {pastMine.length ? (
        <>
          <SectionTitle title="My past parties" />
          {pastMine.map((p) => (
            <PastRow key={p.id} party={p} count={items?.[p.id]?.length ?? 0} />
          ))}
        </>
      ) : null}

      {nothing ? <Button kind="ghost" small label="Load sample parties" onPress={() => loadSamples()} /> : null}

      <Text variant="caption" style={styles.center}>
        Please drink responsibly. Plan a ride home.
      </Text>
    </Screen>
  );
}

function MyPartyCard({ party, items }: { party: Party; items: PartyItem[] }) {
  const { value } = coverage(items);
  return (
    <Card onPress={() => router.push(`/party/${party.id}`)} accessibilityLabel={`${party.title}, ${dayDate(party.dateTime)}. ${coverageLine(items)}.`}>
      <View style={styles.row}>
        <Ring value={value} size={64}>
          <Text style={styles.ringText}>{Math.round(value * 100)}%</Text>
        </Ring>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="h2">{party.title}</Text>
          <Text variant="secondary">{dayDate(party.dateTime)}</Text>
          <Text variant="caption">
            {party.guestCount ? `${plural(party.guestCount, 'guest')} · ` : ''}
            {coverageLine(items)}
          </Text>
        </View>
        <Icon name="chevronRight" size={18} color={colors.brass} />
      </View>
    </Card>
  );
}

function PastRow({ party, count }: { party: Party; count: number }) {
  const line = [shortDate(party.dateTime), party.guestCount ? plural(party.guestCount, 'guest') : null, plural(count, 'drink')].filter(Boolean).join(' · ');
  return (
    <Card onPress={() => router.push(`/party/past/${party.id}`)} accessibilityLabel={`${party.title}. ${line}. See what they served.`}>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text variant="h3">{party.title}</Text>
          <Text variant="caption">{line}</Text>
        </View>
        <Icon name="chevronRight" size={18} color={colors.brass} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  aiRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  aiIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.iconTile, borderWidth: 1, borderColor: colors.oxblood, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  ringText: { fontFamily: fonts.bold, fontSize: 14, color: colors.cream },
  center: { textAlign: 'center' },
});
