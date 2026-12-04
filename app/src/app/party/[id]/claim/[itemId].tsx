import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { imageFor } from '@/data/images';
import * as repo from '@/data/repos';
import type { Store } from '@/data/types';
import { Avatar } from '@/design/components/Avatar';
import { BottleThumb } from '@/design/components/Bottle';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { EmptyShelf } from '@/design/components/Empty';
import { Icon } from '@/design/components/Icon';
import { Ring } from '@/design/components/Ring';
import { SectionTitle } from '@/design/components/Rows';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { fonts } from '@/design/typography';
import { successHaptic } from '@/lib/feel';
import { STORES, STORE_NAME, storeUrl } from '@/lib/links';
import { coverage, coverageLine, GIFT_NOTE, isCovered, itemNote, itemTitle } from '@/lib/party';
import { useQuery } from '@/state/useQuery';
import { useStore } from '@/state/store';
import { track } from '@/lib/analytics';

export default function ClaimItem() {
  const { id, itemId } = useLocalSearchParams<{ id: string; itemId: string }>();
  const { parties, profile, mutate } = useStore();
  const party = parties.find((p) => p.id === id);
  const me = profile?.name || 'You';
  const [gifting, setGifting] = useState(false);
  const items = useQuery((db) => repo.listItems(db, id), [id]);
  const item = items?.find((i) => i.id === itemId);

  if (!party || (items && !item)) {
    return (
      <Screen>
        <BackLink label="Party" />
        <EmptyShelf icon="calendar" title="This drink isn't on the list" body="The host may have removed it." action="Back to Parties" onAction={() => router.replace('/parties')} />
      </Screen>
    );
  }
  if (!item) return <Screen>{null}</Screen>;

  const list = items ?? [];
  const { value } = coverage(list);
  const covering = list.filter((i) => isCovered(i) && i.source !== 'from_bar' && i.claimedBy);
  const mine = item.claimedBy === me && isCovered(item);
  const covered = isCovered(item);
  const big = imageFor(item.imageKey, item.category ?? undefined);

  async function bring() {
    await mutate((db) => repo.setItemSource(db, item!.id, 'claimed', me));
    track('drink_claimed', { how: 'bring' });
    successHaptic();
    toast(`You're bringing ${item!.name}`);
    router.back();
  }
  async function gift(store: Store) {
    try {
      await Linking.openURL(storeUrl(store, [{ name: item!.name, qty: item!.qty, barItemId: null }]));
      await mutate((db) => repo.setItemSource(db, item!.id, 'gifted', me));
      track('drink_claimed', { how: 'gift', store });
      successHaptic();
      toast(`Gift opened in ${STORE_NAME[store]}. Send it to the host's address.`);
      router.back();
    } catch {
      toast(`Could not open ${STORE_NAME[store]}.`, 'warn');
    }
  }
  async function undo() {
    await mutate((db) => repo.setItemSource(db, item!.id, 'needed', null));
    toast('Back to Needs someone');
  }

  return (
    <Screen>
      <BackLink label={party.title} />
      <View style={styles.hero}>
        <Ring value={value} size={200} stroke={10}>
          {big ? <BottleThumb imageUri={item.imageKey} category={item.category} level={1} w={84} h={120} /> : <Icon name="glass" size={56} color={colors.brass} />}
        </Ring>
        <Text variant="title" accessibilityRole="header" style={styles.center}>
          {itemTitle(item)}
        </Text>
        <Text variant="secondary" style={styles.center}>
          For {party.title}
        </Text>
        <Text variant="caption" style={styles.center}>
          {coverageLine(list)}
        </Text>
      </View>

      {covered ? (
        <Card>
          <Text variant="h3">{itemNote(item, me, party.isMine ? null : party.hostName)}</Text>
          {mine ? <Button small kind="ghost" label="I can't bring it after all" onPress={undo} style={{ marginTop: 8 }} /> : null}
        </Card>
      ) : gifting ? (
        <>
          <SectionTitle title="Send it as a gift" />
          <Text variant="secondary">Pick a store. You buy it there and have it delivered to the host.</Text>
          <View style={styles.list}>
            {STORES.map((s) => (
              <Card key={s.id} onPress={() => gift(s.id)} accessibilityLabel={`${s.name}. ${s.line}. Opens outside Drinkpicks.`}>
                <View style={styles.store}>
                  <View style={styles.mono}>
                    <Text style={styles.monoText}>{s.name.slice(0, 1)}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text variant="h3">{s.name}</Text>
                    <Text variant="caption">{s.line}</Text>
                  </View>
                  <Icon name="chevronRight" size={18} color={colors.brass} />
                </View>
              </Card>
            ))}
          </View>
          <Text variant="caption" style={styles.center}>
            {GIFT_NOTE}
          </Text>
          <Button kind="ghost" small label="Back" onPress={() => setGifting(false)} />
        </>
      ) : (
        <View style={styles.list}>
          <Button icon="bottle" label="I'll bring it" onPress={bring} />
          <Button kind="secondary" icon="gift" label="Send it as a gift" onPress={() => setGifting(true)} />
          <Text variant="caption" style={styles.center}>
            Drinks are brought or gifted, never paid for in Drinkpicks.
          </Text>
        </View>
      )}

      {covering.length ? (
        <>
          <SectionTitle title="Who's covering it" />
          <View style={styles.list}>
            {covering.map((c) => (
              <View key={c.id} style={styles.person}>
                <Avatar initials={(c.claimedBy ?? '?').slice(0, 2).toUpperCase()} size={36} />
                <View style={{ flex: 1 }}>
                  <Text variant="h3">{c.claimedBy === me ? 'You' : c.claimedBy}</Text>
                  <Text variant="caption">{itemTitle(c)}</Text>
                </View>
                <Text variant="caption" style={{ color: colors.sage }}>
                  {c.source === 'gifted' ? 'Gift' : 'Bringing'}
                </Text>
              </View>
            ))}
          </View>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: 8, paddingTop: 4 },
  center: { textAlign: 'center' },
  list: { gap: 10 },
  store: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mono: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.iconTile, borderWidth: 1, borderColor: colors.oxblood, alignItems: 'center', justifyContent: 'center' },
  monoText: { fontFamily: fonts.serif, fontSize: 20, color: colors.brass },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
});
