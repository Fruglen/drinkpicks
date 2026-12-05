import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, RefreshControl, StyleSheet, View } from 'react-native';
import * as repo from '@/data/repos';
import { Avatar } from '@/design/components/Avatar';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Field } from '@/design/components/Field';
import { Press } from '@/design/components/Press';
import { SectionTitle } from '@/design/components/Rows';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { successHaptic, tapHaptic, warnHaptic } from '@/lib/feel';
import { dayDate, plural, time } from '@/lib/format';
import { getInvite, headCount, inviteLink, listAnswers, noReplies, postUpdate, type Answer, type Invite, type Rsvp } from '@/lib/invites';
import { coverageLine } from '@/lib/party';
import { useNow } from '@/lib/useNow';
import { useStore } from '@/state/store';
import { useQuery } from '@/state/useQuery';

type Tab = Answer | 'waiting';
const TABS: { id: Tab; label: string }[] = [
  { id: 'going', label: 'Going' },
  { id: 'maybe', label: 'Maybe' },
  { id: 'waiting', label: 'No reply' },
  { id: 'cant', label: "Can't" },
];
const BRINGING = { none: '', bottle: 'Bringing a bottle', mixers: 'Bringing mixers', ice: 'Bringing ice and cups' } as const;
const DAY_MS = 86_400_000;

function noteFor(r: Rsvp): string {
  const bits = [BRINGING[r.bringing], r.suggestion ? `Suggested ${r.suggestion}` : '', r.note ?? ''].filter(Boolean);
  return bits.join(' · ') || (r.answer === 'going' ? 'Going' : r.answer === 'maybe' ? 'Maybe' : "Can't go");
}

/** "Who's coming": answers by Going, Maybe, No reply and Can't, reminders and updates. */
export default function Guests() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const party = useStore((s) => s.parties.find((p) => p.id === id));
  const mutate = useStore((s) => s.mutate);
  const local = useQuery(async (db) => ({ guests: await repo.listGuests(db, id), items: await repo.listItems(db, id) }), [id]);
  const [invite, setInvite] = useState<Invite | null>(null);
  const [answers, setAnswers] = useState<Rsvp[]>([]);
  const [tab, setTab] = useState<Tab>('going');
  const [loading, setLoading] = useState(true);
  const [update, setUpdate] = useState('');
  const [posting, setPosting] = useState(false);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const now = useNow();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const inv = await getInvite(id);
      setInvite(inv);
      if (inv) setAnswers(await listAnswers(inv.id));
    } catch {
      toast('Could not load answers. Check your connection.', 'warn');
    } finally {
      setLoading(false);
    }
  }, [id]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!party) {
    return (
      <Screen>
        <BackLink label="Party" />
        <Text variant="secondary">This party isn&apos;t here any more.</Text>
      </Screen>
    );
  }
  if (!invite) {
    return (
      <Screen>
        <BackLink label="Party" />
        <Text variant="secondary">{loading ? 'Loading answers…' : 'No invite yet.'}</Text>
        {!loading ? <Button label="Make the invite" onPress={() => router.replace({ pathname: '/party/[id]/invite/edit', params: { id: party.id } })} /> : null}
      </Screen>
    );
  }

  const link = inviteLink(invite.token);
  const waiting = noReplies(local?.guests ?? [], answers);
  const going = headCount(answers, 'going');
  const days = Math.ceil((Date.parse(invite.draft.startsAt) - now) / DAY_MS);
  const suggestions = answers.filter((r) => r.suggestion && r.answer !== 'cant');
  const onList = new Set((local?.items ?? []).map((i) => i.name.toLowerCase()));
  const count = (t: Tab) => (t === 'waiting' ? waiting.length : answers.filter((r) => r.answer === t).length);
  const rows = tab === 'waiting' ? [] : answers.filter((r) => r.answer === tab);

  async function openMessages(body: string) {
    try {
      await Linking.openURL(`sms:&body=${encodeURIComponent(body)}`);
      successHaptic();
    } catch {
      toast('Could not open Messages.', 'warn');
    }
  }

  async function post() {
    const body = update.trim();
    if (!body) return;
    setPosting(true);
    try {
      await postUpdate(invite!.id, body);
      successHaptic();
      toast('Posted on the invite');
      setUpdate('');
    } catch {
      warnHaptic();
      toast('Could not post. Try again.', 'warn');
    } finally {
      setPosting(false);
    }
  }

  async function addSuggestion(name: string) {
    await mutate((db) => repo.addItem(db, party!.id, { name, source: 'needed' }));
    setAdded(new Set(added).add(name.toLowerCase()));
    tapHaptic();
    toast(`${name} is on the drink list`);
  }

  return (
    <Screen
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.brass} />}
      footer={<Button kind="secondary" icon="share" label="Invite more" onPress={() => router.push({ pathname: '/party/[id]/invite/send', params: { id: party.id } })} />}
    >
      <BackLink label="Party" />
      <View style={styles.head}>
        <Text variant="title" accessibilityRole="header">
          Who&apos;s coming
        </Text>
        <Text variant="secondary">
          {invite.draft.title} · {dayDate(invite.draft.startsAt)} · {time(invite.draft.startsAt)}
          {days > 0 ? ` · ${plural(days, 'day')} away` : ''}
        </Text>
      </View>

      <View style={styles.stats} accessibilityRole="tablist">
        {TABS.map((t) => {
          const on = tab === t.id;
          return (
            <Press
              key={t.id}
              onPress={() => setTab(t.id)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${t.label}, ${count(t.id)}`}
              style={[styles.stat, on && styles.statOn]}
            >
              <Text style={[styles.statNum, t.id === 'going' && { color: colors.champagne }]}>{count(t.id)}</Text>
              <Text variant="caption">{t.label}</Text>
            </Press>
          );
        })}
      </View>
      <Text variant="caption">
        {plural(going, 'person', 'people')} with plus-ones. Plan drinks for {going}.
      </Text>

      {tab === 'waiting' ? (
        <Card>
          {waiting.length ? (
            waiting.map((n, i) => (
              <View key={`${n}-${i}`} style={[styles.row, i > 0 && styles.line]}>
                <Avatar initials={n.slice(0, 2).toUpperCase()} size={36} />
                <Text variant="body" style={{ flex: 1 }}>
                  {n}
                </Text>
              </View>
            ))
          ) : (
            <Text variant="secondary">Everyone on your guest list has answered. Guests who answer without being on your list show under Going, Maybe or Can&apos;t.</Text>
          )}
          {waiting.length ? (
            <Button
              small
              label={`Remind the ${plural(waiting.length, 'person', 'people')} who haven't answered`}
              onPress={() => openMessages(`Hey! Can you let me know if you're coming to ${invite.draft.title}? Tap to answer: ${link}`)}
            />
          ) : null}
          <Text variant="caption">From your guest list on this phone. Messages opens so you pick who gets it.</Text>
        </Card>
      ) : (
        <Card>
          {rows.length ? (
            rows.map((r, i) => (
              <View key={r.id} style={[styles.row, i > 0 && styles.line]} accessible accessibilityLabel={`${r.name}. ${noteFor(r)}.${r.plusOnes ? ' Plus one.' : ''}`}>
                <Avatar initials={r.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase()} size={36} />
                <View style={{ flex: 1 }}>
                  <Text variant="h3">{r.name}</Text>
                  <Text variant="caption">{noteFor(r)}</Text>
                </View>
                {r.plusOnes ? (
                  <View style={styles.plus}>
                    <Text variant="captionSm" style={{ color: colors.brass }}>
                      +1
                    </Text>
                  </View>
                ) : null}
              </View>
            ))
          ) : (
            <Text variant="secondary">No one here yet.</Text>
          )}
        </Card>
      )}

      <SectionTitle title="Drink list" />
      <Card onPress={() => router.push(`/party/${party.id}`)} accessibilityLabel={`Drink list. ${coverageLine(local?.items ?? [])}.`}>
        <Text variant="h3">{coverageLine(local?.items ?? [])}</Text>
        <Text variant="caption">{suggestions.length ? `${plural(suggestions.length, 'new suggestion')} from guests` : 'Guests vote on the list from the invite.'}</Text>
      </Card>
      {suggestions.map((r) => {
        const name = r.suggestion!;
        const has = onList.has(name.toLowerCase()) || added.has(name.toLowerCase());
        return (
          <View key={r.id} style={styles.suggestion}>
            <View style={{ flex: 1 }}>
              <Text variant="body">{name}</Text>
              <Text variant="caption">From {r.name}</Text>
            </View>
            {has ? <Text variant="caption">On the list</Text> : <Button small kind="secondary" label="Add" accessibilityLabel={`Add ${name} to the drink list`} onPress={() => addSuggestion(name)} />}
          </View>
        );
      })}

      <SectionTitle title="Update everyone" />
      <Field placeholder="Starting at 9 now. Parking out back." value={update} onChangeText={setUpdate} maxLength={500} multiline style={styles.multi} accessibilityLabel="Update for your guests" />
      <View style={styles.actions}>
        <Button small label="Post on the invite" onPress={post} loading={posting} disabled={!update.trim()} />
        <Button small kind="secondary" label="Send in Messages" disabled={!update.trim()} onPress={() => openMessages(`${update.trim()}\n${link}`)} />
      </View>
      <Text variant="caption">Guests see posts when they open the invite.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: 6 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, minHeight: 64, borderRadius: 14, borderWidth: 1, borderColor: colors.raised, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', gap: 2 },
  statOn: { borderColor: colors.brass, backgroundColor: colors.iconTile },
  statNum: { fontSize: 24, lineHeight: 28, color: colors.cream, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  plus: { borderWidth: 1, borderColor: colors.brass, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  suggestion: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 4 },
  multi: { minHeight: 72, textAlignVertical: 'top' },
  actions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
});
