import { router } from 'expo-router';
import { useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import * as repo from '@/data/repos';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Field } from '@/design/components/Field';
import { EmptyShelf } from '@/design/components/Empty';
import { Icon } from '@/design/components/Icon';
import { DrinkLine } from '@/design/components/PartyBits';
import { Press } from '@/design/components/Press';
import { SectionTitle } from '@/design/components/Rows';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { selectHaptic, successHaptic, tapHaptic } from '@/lib/feel';
import { huntTip, isAllocated, splitHunt } from '@/lib/hunt';
import { plural } from '@/lib/format';
import { useStore } from '@/state/store';
import { wishlistMessage } from '@/lib/share-text';

export default function Wishlist() {
  const { wishlist, friends, restock, mutate } = useStore();
  const onRestock = new Set(restock.map((r) => r.name.toLowerCase()));
  const { hunting, wishes } = splitHunt(wishlist);
  const [huntName, setHuntName] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});

  const addHunt = async () => {
    const name = huntName.trim();
    if (!name) return;
    await mutate((db) => repo.addHunt(db, name));
    setHuntName('');
    successHaptic();
    toast(isAllocated(name) ? `${name} is on your hunt list. Stores often sell it by lottery.` : `${name} is on your hunt list`);
  };
  const toggleHunt = async (id: string, on: boolean, name: string) => {
    await mutate((db) => repo.setHunt(db, id, on));
    selectHaptic();
    toast(on ? `Hunting for ${name}` : `${name} moved back to your wishlist`);
  };
  const saveNote = (id: string, hunt: boolean) => {
    const note = notes[id];
    if (note === undefined) return;
    mutate((db) => repo.setHunt(db, id, hunt, note)).catch(() => {});
  };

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

      <View style={{ gap: 10 }}>
        <SectionTitle title={hunting.length ? `Hunting (${hunting.length})` : 'Hunt list'} />
        <Text variant="caption">Rare bottles you are looking for, with your own notes on where you looked.</Text>
        <View style={styles.huntRow}>
          <View style={{ flex: 1 }}>
            <Field placeholder="A bottle to hunt for, like Weller 12" value={huntName} onChangeText={setHuntName} onSubmitEditing={addHunt} returnKeyType="done" maxLength={80} accessibilityLabel="A bottle to hunt for" />
          </View>
          <Button small kind="secondary" icon="search" label="Hunt" onPress={addHunt} disabled={!huntName.trim()} />
        </View>
        {hunting.map((w) => (
          <Card key={w.id}>
            <View style={{ gap: 8 }}>
              <View style={styles.right}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="h3" style={{ fontSize: 15 }}>{w.name}</Text>
                  <Text variant="caption" style={{ color: isAllocated(w.name) ? colors.brass : colors.mist }}>{huntTip(w.name)}</Text>
                </View>
                <Button small kind="ghost" label="Stop hunting" onPress={() => toggleHunt(w.id, false, w.name)} accessibilityLabel={`Stop hunting for ${w.name}. Keeps it on your wishlist`} />
              </View>
              <Field
                placeholder="Where you looked, drop days, store names"
                value={notes[w.id] ?? w.huntNote ?? ''}
                onChangeText={(t) => setNotes((n) => ({ ...n, [w.id]: t }))}
                onEndEditing={() => saveNote(w.id, true)}
                maxLength={300}
                multiline
                accessibilityLabel={`Notes for ${w.name}`}
              />
            </View>
          </Card>
        ))}
      </View>

      {wishes.length ? <SectionTitle title="Wishlist" /> : null}
      {wishlist.length === 0 ? (
        <EmptyShelf icon="heart" title="Nothing saved yet" body="Open a friend's bar and tap a bottle to save it." action="See friends' bars" onAction={() => router.replace('/friends')} />
      ) : (
        <View style={styles.list}>
          {wishes.map((w) => {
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
                    <Press onPress={() => toggleHunt(w.id, true, w.name)} accessibilityLabel={`Hunt for ${w.name}`} accessibilityHint="Moves it to your hunt list, for bottles that are hard to find" style={styles.remove}>
                      <Icon name="search" size={16} color={colors.brass} />
                    </Press>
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
  huntRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  remove: { minWidth: 32, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
});
