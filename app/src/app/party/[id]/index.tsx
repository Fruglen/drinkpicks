import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Share, StyleSheet, View } from 'react-native';
import * as repo from '@/data/repos';
import { AvatarStack } from '@/design/components/Avatar';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { EmptyShelf } from '@/design/components/Empty';
import { Field } from '@/design/components/Field';
import { Icon } from '@/design/components/Icon';
import { CoveredTag, DateBlock, DrinkLine } from '@/design/components/PartyBits';
import { Press } from '@/design/components/Press';
import { Ring } from '@/design/components/Ring';
import { SectionTitle } from '@/design/components/Rows';
import { BackLink, Screen } from '@/design/components/Screen';
import { Segmented } from '@/design/components/Segmented';
import { Sheet } from '@/design/components/Sheet';
import { Text } from '@/design/components/Text';
import { InviteEntry } from '@/features/invites/InviteEntry';
import { StoreQuotesEntry } from '@/features/party/StoreQuotesEntry';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { fonts } from '@/design/typography';
import { selectHaptic, tapHaptic } from '@/lib/feel';
import { plural, shortDate, time, weekday } from '@/lib/format';
import { kindLabel } from '@/lib/party-kinds';
import { getInvite, inviteLine, inviteLink } from '@/lib/invites';
import { coverage, coverageLine, extrasLine, isCovered, isPast, itemNote, itemTitle, rsvpCounts } from '@/lib/party';
import { useNow } from '@/lib/useNow';
import { RideHome } from '@/features/party/RideHome';
import { MenuCardSheet } from '@/features/party/MenuCard';
import { PARTY_THEMES, themeItems, type PartyTheme } from '@/lib/party-themes';
import { useQuery } from '@/state/useQuery';
import { useStore } from '@/state/store';
import { track } from '@/lib/analytics';
import { addPartyToCalendar } from '@/lib/calendar';

const TABS = ['list', 'ideas'] as const;
type Tab = (typeof TABS)[number];

export default function PartyPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { parties, bar, profile, friends, mutate } = useStore();
  const party = parties.find((p) => p.id === id);
  const now = useNow();
  const me = profile?.name || 'You';
  const [tab, setTab] = useState<Tab>('list');
  const [newDrink, setNewDrink] = useState('');
  const [idea, setIdea] = useState('');
  const [barSheet, setBarSheet] = useState(false);
  const [themeSheet, setThemeSheet] = useState(false);
  const [copySheet, setCopySheet] = useState(false);
  const [menuSheet, setMenuSheet] = useState(false);

  const data = useQuery(
    async (db) => ({
      guests: await repo.listGuests(db, id),
      items: await repo.listItems(db, id),
      ideas: await repo.listSuggestions(db, id),
      extras: await repo.listExtras(db, id),
    }),
    [id],
  );

  if (!party) {
    return (
      <Screen>
        <BackLink label="Parties" />
        <EmptyShelf icon="calendar" title="This party isn't here" body="It may have been deleted." action="Back to Parties" onAction={() => router.replace('/parties')} />
      </Screen>
    );
  }

  const guests = data?.guests ?? [];
  const items = data?.items ?? [];
  const ideas = data?.ideas ?? [];
  const extras = data?.extras ?? [];
  const host = party.isMine;
  const hostFriend = !host && party.hostName ? friends.find((f) => f.id === party.hostId || f.name === party.hostName) ?? null : null;
  const { going, waiting } = rsvpCounts(guests);
  const { value } = coverage(items);
  const open = items.filter((i) => !isCovered(i)).length;
  const pastParties = parties.filter((p) => p.id !== party.id && isPast(p, now));
  const onList = new Set(items.map((i) => i.name.toLowerCase()));

  async function addDrink() {
    const name = newDrink.trim();
    if (!name) return;
    await mutate((db) => repo.addItem(db, party!.id, { name, source: 'needed' }));
    setNewDrink('');
    tapHaptic();
  }
  async function applyTheme(t: PartyTheme) {
    const add = themeItems(t, bar, items.map((i) => i.name));
    setThemeSheet(false);
    if (!add.length) {
      toast(`Every ${t.name} drink is already on the list`);
      return;
    }
    await mutate(async (db) => {
      for (const it of add) await repo.addItem(db, party!.id, it);
    });
    tapHaptic();
    const mine = add.filter((x) => x.source === 'from_bar').length;
    toast(`Added ${plural(add.length, 'drink')}${mine ? `. ${mine} from your bar` : ''}`);
  }
  async function suggest() {
    const name = idea.trim();
    if (!name) return;
    await mutate((db) => repo.addSuggestion(db, party!.id, name, me));
    setIdea('');
    toast('Suggestion sent');
  }
  // Guests get one short line and the invite link (a card in Messages), never the whole drink list.
  // No invite yet, or its link is off: open the invite so the host can make or turn it on first.
  async function share() {
    tapHaptic();
    const inv = await getInvite(party!.id).catch(() => null);
    if (!inv || !inv.linkEnabled) {
      router.push({ pathname: inv ? '/party/[id]/invite/send' : items.length ? '/party/[id]/drinks-set' : '/party/[id]/invite/edit', params: { id: party!.id } });
      return;
    }
    try {
      await Share.share({ message: inviteLine(inv.draft), url: inviteLink(inv.token) });
    } catch {
      toast('Could not open the share sheet.', 'warn');
    }
  }
  function confirmDelete() {
    Alert.alert('Delete this party?', 'The drink list, suggestions and extras go too. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await mutate((db) => repo.deleteParty(db, party!.id));
          toast('Party deleted');
          router.replace('/parties');
        },
      },
    ]);
  }

  return (
    <Screen footer={<Button icon="share" label="Send the invite" onPress={share} />}>
      <BackLink label="Parties" />

      <View style={styles.top}>
        <DateBlock iso={party.dateTime} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="title" accessibilityRole="header" style={styles.title}>
            {party.title}
          </Text>
          <Text variant="secondary">
            {weekday(party.dateTime)} · {time(party.dateTime)}
            {party.place ? ` · ${party.place}` : ''}
          </Text>
          <Text variant="caption">
            {kindLabel(party.kind, party.kindLabel)}
            {!host && party.hostName ? ` · Hosted by ${party.hostName}` : ''}
          </Text>
        </View>
      </View>

      {guests.length ? (
        <View style={styles.guests} accessible accessibilityLabel={`${going} going. ${waiting} haven't answered.`}>
          <AvatarStack people={guests.slice(0, 3).map((g) => ({ initials: g.initials ?? g.name.slice(0, 2), color: g.color }))} extra={Math.max(0, guests.length - 3)} />
          <Text variant="secondary">
            {going} going{waiting ? ` · ${waiting} haven't answered` : ''}
          </Text>
        </View>
      ) : party.guestCount ? (
        <Text variant="secondary">{`Planning for about ${plural(party.guestCount, 'guest')}`}</Text>
      ) : null}

      {hostFriend && hostFriend.bar.length && !isPast(party, now) ? (
        <Button small kind="ghost" icon="gift" label={`Pick a host gift for ${hostFriend.name}`} onPress={() => router.push({ pathname: '/gift/[id]', params: { id: hostFriend.id } })} style={{ alignSelf: 'flex-start' }} />
      ) : null}

      {!isPast(party, now) && !party.isSample ? (
        <View style={styles.calRow}>
          <Button
            small
            kind="ghost"
            icon="calendar"
            label="Add to Calendar"
            onPress={() =>
              addPartyToCalendar({ title: party.title, startsAt: party.dateTime, place: party.place })
                .then((saved) => {
                  if (saved) toast('Added to your calendar');
                })
                .catch(() => Alert.alert('Calendar did not open', 'Try again in a moment.'))
            }
          />
        </View>
      ) : null}

      <Card>
        <View style={styles.coverRow}>
          <Ring value={value} size={56} stroke={6}>
            <Text style={styles.ringText}>{Math.round(value * 100)}%</Text>
          </Ring>
          <View style={{ flex: 1 }}>
            <Text variant="h3">{coverageLine(items)}</Text>
            <Text variant="caption">{open ? `${plural(open, 'drink')} still need${open === 1 ? 's' : ''} someone` : items.length ? 'Every drink is covered' : 'Add drinks below'}</Text>
          </View>
        </View>
      </Card>

      <Segmented options={TABS} value={tab} onChange={(t) => { selectHaptic(); setTab(t); }} labels={{ list: 'Drink list', ideas: `Suggestions${ideas.length ? ` (${ideas.length})` : ''}` }} />

      {tab === 'list' ? (
        <>
          <View style={styles.list}>
            {items.length === 0 ? (
              <Card>
                <Text variant="body">No drinks yet.</Text>
                <Text variant="secondary">{host ? 'Add a drink, pick a theme, pick from your bar, or copy a past party.' : 'Suggest a drink to the host.'}</Text>
              </Card>
            ) : null}
            {items.map((it) => {
              const covered = isCovered(it);
              return (
                <DrinkLine
                  key={it.id}
                  name={itemTitle(it)}
                  photoName={it.name}
                  note={itemNote(it, me, host ? null : party.hostName)}
                  noteColor={covered ? undefined : colors.wineRose}
                  imageKey={it.imageKey}
                  category={it.category}
                  onPress={it.source === 'from_bar' ? undefined : () => router.push(`/party/${party.id}/claim/${it.id}`)}
                  accessibilityLabel={
                    it.source === 'from_bar'
                      ? undefined
                      : covered
                        ? `${itemTitle(it)}. ${itemNote(it, me, host ? null : party.hostName)}. Open to see who is bringing it.`
                        : `${itemTitle(it)}. Needs someone. Claim it.`
                  }
                  right={
                    <View style={styles.right}>
                      {covered ? (
                        <CoveredTag />
                      ) : (
                        <Button small label="Claim it" onPress={() => router.push(`/party/${party.id}/claim/${it.id}`)} accessibilityLabel={`Claim ${it.name}`} />
                      )}
                      {host ? (
                        <Press onPress={() => mutate((db) => repo.removeItem(db, it.id))} accessibilityLabel={`Remove ${it.name} from the list`} style={styles.remove}>
                          <Icon name="close" size={16} color={colors.dust} />
                        </Press>
                      ) : null}
                    </View>
                  }
                />
              );
            })}
          </View>
          {host ? (
            <>
              <View style={styles.addRow}>
                <View style={{ flex: 1 }}>
                  <Field placeholder="Add a drink, like Aperol" value={newDrink} onChangeText={setNewDrink} onSubmitEditing={addDrink} returnKeyType="done" accessibilityLabel="Add a drink to the list" />
                </View>
                <Button small kind="secondary" icon="plus" label="Add" onPress={addDrink} disabled={!newDrink.trim()} />
              </View>
              <View style={styles.wrap}>
                <Button small kind="ghost" icon="sparkle" label="Plan the drinks" onPress={() => router.push({ pathname: '/party/plan-ai', params: { party: party.id } })} />
                <Button small kind="ghost" icon="share" label={party.shareToken ? 'Party link' : 'Share a link'} onPress={() => router.push({ pathname: '/party/[id]/share', params: { id: party.id } })} />
                <Button small kind="ghost" icon="glass" label="Pick a theme" onPress={() => setThemeSheet(true)} />
                {items.length ? <Button small kind="ghost" icon="frame" label="Menu card" onPress={() => setMenuSheet(true)} /> : null}
                {bar.length ? <Button small kind="ghost" icon="bottle" label="Add from my bar" onPress={() => setBarSheet(true)} /> : null}
                {pastParties.length ? <Button small kind="ghost" icon="copy" label="Copy drinks from a past party" onPress={() => setCopySheet(true)} /> : null}
              </View>
            </>
          ) : null}
        </>
      ) : (
        <>
          <Text variant="secondary">Guests suggest drinks. {host ? 'You choose.' : 'The host chooses.'}</Text>
          <View style={styles.list}>
            {ideas.length === 0 ? (
              <Card>
                <Text variant="body">No suggestions yet.</Text>
              </Card>
            ) : null}
            {ideas.map((s) => (
              <DrinkLine
                key={s.id}
                name={s.name}
                note={`From ${s.suggestedBy}`}
                imageKey={s.imageKey}
                right={
                  <View style={styles.right}>
                    <Press
                      onPress={() => { selectHaptic(); track('drink_voted', { where: 'app' }); mutate((db) => repo.toggleVote(db, s.id)); }}
                      accessibilityLabel={`${s.voted ? 'Remove my vote for' : 'Vote for'} ${s.name}. ${plural(s.votes, 'vote')}.`}
                      accessibilityState={{ selected: s.voted }}
                      style={[styles.vote, s.voted && styles.voted]}>
                      <Text style={styles.voteText}>▲ {s.votes}</Text>
                    </Press>
                    {host ? (
                      <Button
                        small
                        kind={s.added ? 'primary' : 'secondary'}
                        label={s.added ? 'Added' : 'Add'}
                        disabled={s.added}
                        onPress={async () => { await mutate((db) => repo.acceptSuggestion(db, s.id)); toast(`${s.name} is on the list`); }}
                        accessibilityLabel={s.added ? `${s.name} is on the list` : `Add ${s.name} to the drink list`}
                      />
                    ) : null}
                  </View>
                }
              />
            ))}
          </View>
          <View style={styles.addRow}>
            <View style={{ flex: 1 }}>
              <Field placeholder="Suggest a drink" value={idea} onChangeText={setIdea} onSubmitEditing={suggest} returnKeyType="send" accessibilityLabel="Suggest a drink" />
            </View>
            <Button small kind="secondary" label="Suggest" onPress={suggest} disabled={!idea.trim()} />
          </View>
        </>
      )}

      {host ? (
        <>
          <SectionTitle title="Invite" />
          <InviteEntry partyId={party.id} hasDrinks={items.length > 0} over={isPast(party, now)} />
          {isPast(party, now) ? null : <StoreQuotesEntry partyId={party.id} />}
        </>
      ) : null}

      <SectionTitle title="Extras" />
      <Card onPress={() => router.push(`/party/${party.id}/extras`)} accessibilityLabel={`Chip in for extras. ${extrasLine(extras)}. Food and supplies only.`}>
        <View style={styles.coverRow}>
          <Icon name="gift" size={22} color={colors.brass} />
          <View style={{ flex: 1 }}>
            <Text variant="h3">Chip in for extras</Text>
            <Text variant="caption">{extrasLine(extras)}. Food, ice, mixers and cups only.</Text>
          </View>
          <Icon name="chevronRight" size={18} color={colors.brass} />
        </View>
      </Card>

      {host && items.length >= 2 ? (
        <Card onPress={() => router.push({ pathname: '/party/[id]/tasting', params: { id: party.id } })} accessibilityLabel="Tasting score cards. Everyone scores each drink, blind if you like">
          <View style={styles.coverRow}>
            <Icon name="star" size={22} color={colors.brass} />
            <View style={{ flex: 1 }}>
              <Text variant="h3">Tasting score cards</Text>
              <Text variant="caption">Everyone scores each drink, blind if you like</Text>
            </View>
            <Icon name="chevronRight" size={18} color={colors.brass} />
          </View>
        </Card>
      ) : null}

      {host ? (
        <Button kind="ghost" small icon="trash" label="Delete this party" onPress={confirmDelete} />
      ) : null}

      <RideHome startsAt={party.dateTime} now={now} />

      <Text variant="caption" style={styles.center}>
        Please drink responsibly. Plan a ride home.
      </Text>

      <Sheet visible={barSheet} onClose={() => setBarSheet(false)} title="Add from my bar">
        <View style={styles.list}>
          {bar.map((b) => {
            const has = onList.has(b.name.toLowerCase());
            return (
              <DrinkLine
                key={b.id}
                name={b.name}
                note={has ? 'On the list' : b.category}
                imageKey={b.imageUri}
                category={b.category}
                right={
                  <Button
                    small
                    kind={has ? 'primary' : 'secondary'}
                    label={has ? 'Added' : 'Add'}
                    disabled={has}
                    onPress={() => mutate((db) => repo.addItem(db, party.id, { name: b.name, category: b.category, imageKey: b.imageUri, source: 'from_bar', barItemId: b.id }))}
                    accessibilityLabel={has ? `${b.name} is on the list` : `Add ${b.name} from my bar`}
                  />
                }
              />
            );
          })}
        </View>
      </Sheet>

      <MenuCardSheet visible={menuSheet} onClose={() => setMenuSheet(false)} title={party.title} dateTime={party.dateTime} host={party.hostName} items={items} />

      <Sheet visible={themeSheet} onClose={() => setThemeSheet(false)} title="Pick a theme">
        <Text variant="secondary">Adds a starting drink list. Bottles on your shelf count as yours. Change anything after.</Text>
        <View style={styles.list}>
          {PARTY_THEMES.map((t) => (
            <Card key={t.id} onPress={() => applyTheme(t)} accessibilityLabel={`${t.name}. ${t.line}. Adds ${t.drinks.map((d) => d.name).join(', ')}`}>
              <Text variant="h3">{t.name}</Text>
              <Text variant="caption">{t.drinks.map((d) => d.name).join(' · ')}</Text>
            </Card>
          ))}
        </View>
      </Sheet>

      <Sheet visible={copySheet} onClose={() => setCopySheet(false)} title="Copy drinks from a past party">
        <View style={styles.list}>
          {pastParties.map((p) => (
            <Card
              key={p.id}
              onPress={async () => {
                await mutate((db) => repo.copyItems(db, p.id, party.id));
                setCopySheet(false);
                toast(`Copied the list from ${p.title}`);
              }}
              accessibilityLabel={`Copy drinks from ${p.title}`}>
              <Text variant="h3">{p.title}</Text>
              <Text variant="caption">{shortDate(p.dateTime)}</Text>
            </Card>
          ))}
          <Text variant="caption">Drinks already on your list are skipped. Copied drinks start as Needs someone.</Text>
        </View>
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  calRow: { flexDirection: 'row' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  title: { fontSize: 30, lineHeight: 33 },
  guests: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  coverRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  ringText: { fontFamily: fonts.bold, fontSize: 13, color: colors.cream },
  list: { gap: 10 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  remove: { minWidth: 32, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  vote: { minWidth: 52, minHeight: 36, borderRadius: 18, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  voted: { backgroundColor: colors.oxbloodDark, borderColor: colors.oxblood },
  voteText: { fontFamily: fonts.bold, fontSize: 14, color: colors.brass },
  center: { textAlign: 'center' },
});
