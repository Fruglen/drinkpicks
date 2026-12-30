import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import * as repo from '@/data/repos';
import { BottleThumb } from '@/design/components/Bottle';
import { Button } from '@/design/components/Button';
import { EmptyShelf } from '@/design/components/Empty';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { successHaptic } from '@/lib/feel';
import { giftIdeas, type GiftIdea } from '@/lib/gift-helper';
import { useStore } from '@/state/store';

export default function HostGift() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const friend = useStore((s) => s.friends.find((f) => f.id === id));
  const wishlist = useStore((s) => s.wishlist);
  const mutate = useStore((s) => s.mutate);
  const ideas = useMemo(() => (friend ? giftIdeas(friend) : []), [friend]);
  const saved = new Set(wishlist.map((w) => w.name.toLowerCase()));

  if (!friend) {
    return (
      <Screen>
        <BackLink label="Friends" />
        <EmptyShelf icon="friends" title="This friend isn't here" action="Back to Friends" onAction={() => router.replace('/friends')} />
      </Screen>
    );
  }

  const save = async (g: GiftIdea) => {
    if (saved.has(g.name.toLowerCase())) return;
    await mutate((db) => repo.toggleWish(db, { name: g.name, category: g.category, imageUri: null, fromFriendId: friend.id }));
    successHaptic();
    toast(`${g.name} is on your Want to buy list`);
  };

  return (
    <Screen>
      <BackLink label={`${friend.name}'s Bar`} />
      <View style={styles.head}>
        <Text variant="overline">Host gift</Text>
        <Text variant="title" accessibilityRole="header">
          A bottle for {friend.name}
        </Text>
        <Text variant="secondary">Picked from what {friend.name} keeps on the shelf. Save one, then buy it at any store you like.</Text>
      </View>

      {ideas.length === 0 ? (
        <EmptyShelf icon="gift" title={`${friend.name} hasn't shared a bar yet`} body="Once they share their bar, gift ideas show up here." />
      ) : (
        <View style={{ gap: 10 }}>
          {ideas.map((g, i) => {
            const on = saved.has(g.name.toLowerCase());
            return (
              <Animated.View key={g.name} entering={FadeInDown.delay(i * 50).duration(320)} style={styles.card} accessible accessibilityLabel={`${g.name}. ${g.why}.${on ? ' On your Want to buy list.' : ''}`}>
                <BottleThumb name={g.name} level={1} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="h3" style={{ fontSize: 15 }}>{g.name}</Text>
                  <Text variant="caption" style={{ color: g.reason === 'refill' ? colors.brass : colors.mist }}>{g.why}</Text>
                </View>
                <Button small kind={on ? 'primary' : 'secondary'} icon={on ? 'check' : 'heart'} label={on ? 'Saved' : 'Save'} onPress={() => save(g)} disabled={on} />
              </Animated.View>
            );
          })}
        </View>
      )}

      <Text variant="captionSm" style={{ textAlign: 'center', marginTop: 4 }}>
        Drinkpicks does not sell drinks or alcohol. Gifts are for adults 21+.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: 6 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.raised },
});
