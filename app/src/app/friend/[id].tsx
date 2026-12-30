import { router, useLocalSearchParams } from 'expo-router';
import { Alert, StyleSheet, View } from 'react-native';
import { gridColumns, useLayout } from '@/design/layout';
import * as repo from '@/data/repos';
import { Avatar } from '@/design/components/Avatar';
import { ShelfGrid } from '@/design/components/Bottle';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { EmptyShelf } from '@/design/components/Empty';
import { Icon } from '@/design/components/Icon';
import { SectionTitle } from '@/design/components/Rows';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { selectHaptic } from '@/lib/feel';
import { plural, shortDate } from '@/lib/format';
import { isPast } from '@/lib/party';
import { useNow } from '@/lib/useNow';
import { useStore } from '@/state/store';

export default function FriendBar() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { columnWidth: width } = useLayout();
  const { friends, wishlist, parties, mutate } = useStore();
  const now = useNow();
  const friend = friends.find((f) => f.id === id);

  if (!friend) {
    return (
      <Screen>
        <BackLink label="Friends" />
        <EmptyShelf icon="friends" title="This friend isn't here" action="Back to Friends" onAction={() => router.replace('/friends')} />
      </Screen>
    );
  }

  const wished = new Set(wishlist.map((w) => w.name));
  const bottles = friend.bar.map((b, n) => ({ id: `${friend.id}-${n}`, name: b.name, category: b.category, level: b.level, imageUri: b.imageKey ?? null }));
  const past = parties.filter((p) => !p.isMine && p.hostName === friend.name && isPast(p, now));

  async function heart(name: string, category: string, imageKey: string | null) {
    selectHaptic();
    const added = await mutate((db) => repo.toggleWish(db, { name, category, imageUri: imageKey, fromFriendId: friend!.id }));
    toast(added ? `${name} is on your wishlist` : `Removed ${name} from your wishlist`);
  }
  function remove() {
    Alert.alert(`Remove ${friend!.name}?`, 'They leave your friends list and groups.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          await mutate((db) => repo.removeFriend(db, friend!.id));
          router.replace('/friends');
        },
      },
    ]);
  }

  return (
    <Screen>
      <BackLink label="Friends" />
      <View style={styles.head}>
        <Avatar initials={friend.initials} color={friend.color} size={56} ring />
        <View style={{ flex: 1 }}>
          <Text variant="title" accessibilityRole="header">
            {friend.name}&apos;s Bar
          </Text>
          <Text variant="secondary">
            {plural(bottles.length, 'bottle')}{friend.isSample ? ' · Sample' : ''}
          </Text>
        </View>
      </View>

      {bottles.length ? (
        <>
          <Text variant="caption">Tap a bottle to save it to your wishlist.</Text>
          <ShelfGrid
            bottles={bottles}
            width={width}
            columns={gridColumns(width, 3, 170)}
            onPress={(b) => heart(b.name, b.category, b.imageUri ?? null)}
            hint="Saves it to your wishlist, or removes it"
            badgeFor={(b) => (
              <View accessibilityLabel={wished.has(b.name) ? 'On your wishlist' : 'Not on your wishlist'}>
                <Icon name="heart" size={20} color={wished.has(b.name) ? colors.wineRose : colors.dust} filled={wished.has(b.name)} />
              </View>
            )}
          />
        </>
      ) : (
        <EmptyShelf icon="bottle" title={`${friend.name} hasn't shared a bar yet`} body="Ask them to tap Share my bar in Drinkpicks and send you the list." />
      )}

      {bottles.length ? (
        <Card tinted onPress={() => router.push({ pathname: '/gift/[id]', params: { id: friend.id } })} accessibilityLabel={`Pick a host gift for ${friend.name}`}>
          <View style={styles.row}>
            <Icon name="gift" size={22} color={colors.brass} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="h3" style={{ fontSize: 15 }}>Going to {friend.name}&apos;s?</Text>
              <Text variant="caption" style={{ color: colors.mist }}>Pick a host gift from what they like</Text>
            </View>
            <Icon name="chevronRight" size={18} color={colors.brass} />
          </View>
        </Card>
      ) : null}

      {past.length ? (
        <>
          <SectionTitle title={`${friend.name}'s past parties`} />
          {past.map((p) => (
            <Card key={p.id} onPress={() => router.push(`/party/past/${p.id}`)} accessibilityLabel={`${p.title}, ${shortDate(p.dateTime)}. See what they served.`}>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text variant="h3">{p.title}</Text>
                  <Text variant="caption">{shortDate(p.dateTime)}</Text>
                </View>
                <Icon name="chevronRight" size={18} color={colors.brass} />
              </View>
            </Card>
          ))}
        </>
      ) : null}

      <Button kind="ghost" small icon="trash" label={`Remove ${friend.name}`} onPress={remove} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
