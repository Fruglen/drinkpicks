import { router } from 'expo-router';
import { useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import * as repo from '@/data/repos';
import type { FriendGroup, Visibility } from '@/data/types';
import { Avatar, AvatarStack } from '@/design/components/Avatar';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { EmptyShelf } from '@/design/components/Empty';
import { Field } from '@/design/components/Field';
import { Icon } from '@/design/components/Icon';
import { Press } from '@/design/components/Press';
import { SectionTitle } from '@/design/components/Rows';
import { Screen } from '@/design/components/Screen';
import { Segmented } from '@/design/components/Segmented';
import { Sheet } from '@/design/components/Sheet';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { selectHaptic, tapHaptic } from '@/lib/feel';
import { plural } from '@/lib/format';
import { inviteFriendText, shareBarText, VISIBILITY_LABEL, VISIBILITY_TEXT } from '@/lib/share';
import { useStore } from '@/state/store';

const VIS = ['public', 'friends', 'private'] as const;

export default function FriendsTab() {
  const { profile, friends, groups, bar, wishlist, mutate } = useStore();
  const visibility: Visibility = profile?.visibility ?? 'private';
  const me = profile?.name ?? '';
  const [name, setName] = useState('');
  const [groupName, setGroupName] = useState('');
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const group = groups.find((g) => g.id === openGroup) ?? null;

  async function setVis(v: Visibility) {
    selectHaptic();
    await mutate((db) => repo.updateProfile(db, { visibility: v }));
    toast(v === 'private' ? 'Your bar is private' : v === 'friends' ? 'Friends can see your bar' : 'Your bar is public');
  }
  async function invite() {
    try {
      await Share.share({ message: inviteFriendText(me) });
    } catch {
      toast('Could not open the share sheet.', 'warn');
    }
  }
  async function shareBar() {
    try {
      await Share.share({ message: shareBarText(me, bar.filter((b) => b.visibleToFriends)) });
    } catch {
      toast('Could not open the share sheet.', 'warn');
    }
  }
  async function addFriend() {
    const n = name.trim();
    if (!n) return;
    await mutate((db) => repo.addFriend(db, { name: n }));
    setName('');
    tapHaptic();
    toast(`${n} added. Send them an invite so they can share their bar.`);
  }
  async function addGroup() {
    const n = groupName.trim();
    if (!n) return;
    await mutate((db) => repo.addGroup(db, n));
    setGroupName('');
    tapHaptic();
  }

  return (
    <Screen inTabs>
      <View style={styles.head}>
        <Text variant="title" accessibilityRole="header">
          Friends
        </Text>
        <Text variant="secondary">Share your bar with the people you choose.</Text>
      </View>

      <SectionTitle title="Who can see my bar?" />
      <Segmented options={VIS} value={visibility} onChange={setVis} labels={VISIBILITY_LABEL} />
      <Text variant="secondary" style={{ marginTop: -6 }}>
        {VISIBILITY_TEXT[visibility]}
      </Text>
      {visibility !== 'private' ? (
        <Button small kind="secondary" icon="share" label="Share my bar" onPress={shareBar} />
      ) : null}

      <Card onPress={() => router.push('/wishlist')} accessibilityLabel={`My wishlist. ${plural(wishlist.length, 'bottle')}.`}>
        <View style={styles.row}>
          <Icon name="heart" size={22} color={colors.wineRose} />
          <View style={{ flex: 1 }}>
            <Text variant="h3">My wishlist</Text>
            <Text variant="caption">{wishlist.length ? plural(wishlist.length, 'bottle') : "Heart a bottle on a friend's bar to save it"}</Text>
          </View>
          <Icon name="chevronRight" size={18} color={colors.brass} />
        </View>
      </Card>

      <SectionTitle title="My groups" />
      <View style={styles.list}>
        {groups.map((g) => (
          <GroupCard key={g.id} group={g} onPress={() => setOpenGroup(g.id)} />
        ))}
        <View style={styles.addRow}>
          <View style={{ flex: 1 }}>
            <Field placeholder="New group, like Family" value={groupName} onChangeText={setGroupName} onSubmitEditing={addGroup} returnKeyType="done" accessibilityLabel="New group name" />
          </View>
          <Button small kind="secondary" icon="plus" label="Add" onPress={addGroup} disabled={!groupName.trim()} />
        </View>
      </View>

      <SectionTitle title="Friends' bars" />
      {friends.length === 0 ? (
        <EmptyShelf icon="friends" title="No friends yet" body="Invite a friend. When they join, you can see each other's bars." />
      ) : (
        <View style={styles.list}>
          {friends.map((f) => (
            <Card key={f.id} onPress={() => router.push(`/friend/${f.id}`)} accessibilityLabel={`${f.name}'s bar. ${plural(f.bar.length, 'bottle')}.${f.isSample ? ' Sample.' : ''}`}>
              <View style={styles.row}>
                <Avatar initials={f.initials} color={f.color} size={44} />
                <View style={{ flex: 1 }}>
                  <Text variant="h3">{f.name}&apos;s bar</Text>
                  <Text variant="caption">
                    {f.bar.length ? plural(f.bar.length, 'bottle') : 'Invite sent'}
                    {f.partyCount ? ` · ${plural(f.partyCount, 'party', 'parties')}` : ''}
                  </Text>
                </View>
                {f.isSample ? (
                  <View style={styles.sample}>
                    <Text variant="caption">Sample</Text>
                  </View>
                ) : null}
                <Icon name="chevronRight" size={18} color={colors.brass} />
              </View>
            </Card>
          ))}
        </View>
      )}

      <SectionTitle title="Add a friend" />
      <View style={styles.addRow}>
        <View style={{ flex: 1 }}>
          <Field placeholder="Their name" value={name} onChangeText={setName} onSubmitEditing={addFriend} returnKeyType="done" accessibilityLabel="Friend's name" />
        </View>
        <Button small kind="secondary" icon="plus" label="Add" onPress={addFriend} disabled={!name.trim()} />
      </View>
      <Button icon="share" label="Send an invite" onPress={invite} />
      <Text variant="caption">Friend accounts and real shared bars come with sign-in. Sample friends are marked.</Text>

      <Sheet visible={!!group} onClose={() => setOpenGroup(null)} title={group?.name}>
        {group ? (
          <View style={styles.list}>
            <Text variant="secondary">Tap a friend to add or remove them.</Text>
            {friends.map((f) => {
              const inGroup = group.memberIds.includes(f.id);
              return (
                <Press
                  key={f.id}
                  onPress={() => { selectHaptic(); mutate((db) => repo.setGroupMember(db, group.id, f.id, !inGroup)); }}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: inGroup }}
                  accessibilityLabel={f.name}
                  style={styles.member}>
                  <Avatar initials={f.initials} color={f.color} size={36} />
                  <Text variant="h3" style={{ flex: 1 }}>
                    {f.name}
                  </Text>
                  <Icon name={inGroup ? 'check' : 'plus'} size={18} color={inGroup ? colors.sage : colors.dust} />
                </Press>
              );
            })}
            {friends.length === 0 ? <Text variant="caption">Add a friend first.</Text> : null}
            <Button
              kind="ghost"
              small
              icon="trash"
              label="Delete this group"
              onPress={async () => {
                await mutate((db) => repo.deleteGroup(db, group.id));
                setOpenGroup(null);
                toast('Group deleted');
              }}
            />
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}

function GroupCard({ group, onPress }: { group: FriendGroup; onPress: () => void }) {
  const friends = useStore((s) => s.friends);
  const people = group.memberIds.map((id) => friends.find((f) => f.id === id)).filter((f): f is NonNullable<typeof f> => !!f);
  return (
    <Card onPress={onPress} accessibilityLabel={`${group.name}. ${plural(people.length, 'person', 'people')}. Edit the group.`}>
      <View style={styles.row}>
        {people.length ? (
          <AvatarStack people={people.slice(0, 2).map((p) => ({ initials: p.initials, color: p.color }))} extra={Math.max(0, people.length - 2)} size={32} />
        ) : (
          <Icon name="friends" size={22} color={colors.brass} />
        )}
        <View style={{ flex: 1 }}>
          <Text variant="h3">{group.name}</Text>
          <Text variant="caption">{plural(people.length, 'person', 'people')}</Text>
        </View>
        <Icon name="chevronRight" size={18} color={colors.brass} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  list: { gap: 10 },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sample: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, borderWidth: 1, borderColor: colors.line },
  member: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
});
