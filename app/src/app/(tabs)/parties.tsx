import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import * as repo from '@/data/repos';
import type { Party, PartyItem } from '@/data/types';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Chip } from '@/design/components/Chip';
import { EmptyShelf } from '@/design/components/Empty';
import { Icon } from '@/design/components/Icon';
import { DateBlock } from '@/design/components/PartyBits';
import { Ring } from '@/design/components/Ring';
import { SectionTitle } from '@/design/components/Rows';
import { Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { colors } from '@/design/tokens';
import { fonts } from '@/design/typography';
import { isSignedIn } from '@/lib/community';
import { dayDate, plural, shortDate } from '@/lib/format';
import { listAttending, type Attending } from '@/lib/inviteGuest';
import { listMyInvites } from '@/lib/invites';
import { coverage, coverageLine, isPast } from '@/lib/party';
import { useNow } from '@/lib/useNow';
import { useQuery } from '@/state/useQuery';
import { useStore } from '@/state/store';

type View_ = 'upcoming' | 'past' | 'drafts' | 'hosting' | 'attending';
const VIEWS: { id: View_; label: string }[] = [
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'past', label: 'Past' },
  { id: 'drafts', label: 'Drafts' },
  { id: 'hosting', label: 'Hosting' },
  { id: 'attending', label: 'Attending' },
];

/** The Events home: Upcoming, Past, Drafts, Hosting and Attending. */
export default function PartiesTab() {
  const parties = useStore((s) => s.parties);
  const loadSamples = useStore((s) => s.loadSamples);
  const now = useNow();
  const [view, setView] = useState<View_>('upcoming');
  const [attending, setAttending] = useState<Attending[]>([]);
  const [draftIds, setDraftIds] = useState<Set<string>>(new Set());
  useFocusEffect(
    useCallback(() => {
      listAttending().then(setAttending);
      (async () => {
        if (!(await isSignedIn().catch(() => false))) return;
        const mine = await listMyInvites().catch(() => []);
        setDraftIds(new Set(mine.filter((i) => i.status === 'draft' && i.isHost).map((i) => i.localPartyId)));
      })();
    }, []),
  );
  const items = useQuery(async (db) => {
    const out: Record<string, PartyItem[]> = {};
    for (const p of parties) out[p.id] = await repo.listItems(db, p.id);
    return out;
  }, [parties]);

  const upcoming = parties.filter((p) => !isPast(p, now));
  const mineAll = upcoming.filter((p) => p.isMine);
  const drafts = parties.filter((p) => p.isMine && draftIds.has(p.id));
  const mine = view === 'drafts' ? drafts : view === 'upcoming' || view === 'hosting' ? mineAll : [];
  const invited = view === 'upcoming' || view === 'attending' ? upcoming.filter((p) => !p.isMine) : [];
  const soon = (a: Attending) => Date.parse(a.startsAt) + 6 * 3600_000 > now;
  const guestOf = attending.filter((a) => (view === 'past' ? !soon(a) : view === 'upcoming' || view === 'attending' ? soon(a) : false));
  const pastFriends = view === 'past' ? parties.filter((p) => isPast(p, now) && !p.isMine).reverse() : [];
  const pastMine = view === 'past' || view === 'hosting' ? parties.filter((p) => isPast(p, now) && p.isMine).reverse() : [];
  const nothing = parties.length === 0 && attending.length === 0;
  const empty = !nothing && !mine.length && !invited.length && !guestOf.length && !pastFriends.length && !pastMine.length;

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

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters} accessibilityRole="tablist">
        {VIEWS.map((v) => (
          <Chip key={v.id} label={v.label} selected={view === v.id} onPress={() => setView(v.id)} />
        ))}
      </ScrollView>
      {empty ? <Text variant="secondary">{view === 'drafts' ? 'No drafts. An invite you start and leave shows here.' : view === 'attending' ? 'Invites you open in the app show here.' : 'Nothing here yet.'}</Text> : null}

      {nothing ? (
        <EmptyShelf
          icon="calendar"
          title="No parties yet"
          body="Plan one and share the drink list. Guests claim a bottle to bring."
          action="Plan a party"
          onAction={() => router.push('/party/new')}
        />
      ) : null}

      {mine.length ? <SectionTitle title={view === 'drafts' ? 'Draft invites' : mine.length === 1 ? 'My party' : 'My parties'} /> : null}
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

      {guestOf.length ? <SectionTitle title={view === 'past' ? 'Invites I went to' : 'Invites'} /> : null}
      {guestOf.map((a) => (
        <Card key={a.token} onPress={() => router.push({ pathname: '/invite/[token]', params: { token: a.token } })} accessibilityLabel={`${a.title}, ${dayDate(a.startsAt)}, from ${a.host}.`}>
          <View style={styles.row}>
            <DateBlock iso={a.startsAt} size={48} />
            <View style={{ flex: 1 }}>
              <Text variant="h3" style={a.canceled ? { textDecorationLine: 'line-through' } : undefined}>{a.title}</Text>
              <Text variant="caption">{`${dayDate(a.startsAt)}${a.host ? ` · From ${a.host}` : ''}${a.canceled ? ' · Canceled' : ''}`}</Text>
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
  filters: { gap: 8, paddingRight: 20 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  aiRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  aiIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.iconTile, borderWidth: 1, borderColor: colors.oxblood, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  ringText: { fontFamily: fonts.bold, fontSize: 14, color: colors.cream },
  center: { textAlign: 'center' },
});
