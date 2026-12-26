import { router } from 'expo-router';
import { Share, StyleSheet, View } from 'react-native';
import * as repo from '@/data/repos';
import { Button } from '@/design/components/Button';
import { EmptyShelf } from '@/design/components/Empty';
import { Icon } from '@/design/components/Icon';
import { DrinkLine } from '@/design/components/PartyBits';
import { Press } from '@/design/components/Press';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { tapHaptic } from '@/lib/feel';
import { plural } from '@/lib/format';
import { useStore } from '@/state/store';
import { wishlistMessage } from '@/lib/share-text';

export default function Wishlist() {
  const { wishlist, friends, restock, mutate } = useStore();
  const onRestock = new Set(restock.map((r) => r.name.toLowerCase()));

  return (
    <Screen>
      <BackLink label="Friends" />
      <View style={styles.head}>
        <Text variant="title" accessibilityRole="header">
          My wishlist
        </Text>
        <Text variant="secondary">{wishlist.length ? plural(wishlist.length, 'bottle') + ' you saved.' : 'Bottles you heart show up here.'}</Text>
      </View>

      {wishlist.length ? (
        <Button
          kind="secondary"
          icon="share"
          label="Share my wishlist"
          accessibilityHint="Sends the list by text or any app. Handy for gift ideas."
          onPress={() => Share.share({ message: wishlistMessage(wishlist.map((w) => w.name)) }).catch(() => {})}
        />
      ) : null}

      {wishlist.length === 0 ? (
        <EmptyShelf icon="heart" title="Nothing saved yet" body="Open a friend's bar and tap a bottle to save it." action="See friends' bars" onAction={() => router.replace('/friends')} />
      ) : (
        <View style={styles.list}>
          {wishlist.map((w) => {
            const from = friends.find((f) => f.id === w.fromFriendId);
            const listed = onRestock.has(w.name.toLowerCase());
            return (
              <DrinkLine
                key={w.id}
                name={w.name}
                note={[w.category, from ? `From ${from.name}'s bar` : null].filter(Boolean).join(' · ')}
                imageKey={w.imageUri}
                category={w.category}
                right={
                  <View style={styles.right}>
                    <Button
                      small
                      kind={listed ? 'primary' : 'secondary'}
                      label={listed ? 'On list' : 'Restock'}
                      disabled={listed}
                      onPress={async () => {
                        await mutate((db) => repo.addRestock(db, { name: w.name, category: w.category }));
                        tapHaptic();
                        toast(`${w.name} is on your restock list`);
                      }}
                      accessibilityLabel={listed ? `${w.name} is on your restock list` : `Add ${w.name} to the restock list`}
                    />
                    <Press onPress={() => mutate((db) => repo.removeWish(db, w.id))} accessibilityLabel={`Remove ${w.name} from your wishlist`} style={styles.remove}>
                      <Icon name="close" size={16} color={colors.dust} />
                    </Press>
                  </View>
                }
              />
            );
          })}
        </View>
      )}
      <Text variant="caption" style={styles.center}>
        Other people can&apos;t see your wishlist unless you share it.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: 6 },
  list: { gap: 10 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  remove: { minWidth: 32, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
});
