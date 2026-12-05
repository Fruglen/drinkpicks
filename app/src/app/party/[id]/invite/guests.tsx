import * as Clipboard from 'expo-clipboard';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Linking, RefreshControl, StyleSheet, View } from 'react-native';
import * as repo from '@/data/repos';
import { Avatar } from '@/design/components/Avatar';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Field } from '@/design/components/Field';
import { Press } from '@/design/components/Press';
import { Group, SectionTitle } from '@/design/components/Rows';
import { BackLink, Screen } from '@/design/components/Screen';
import { Segmented } from '@/design/components/Segmented';
import { Sheet } from '@/design/components/Sheet';
import { Stepper } from '@/design/components/Stepper';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { ToggleRow } from '@/design/components/Toggle';
import { colors } from '@/design/tokens';
import { successHaptic, tapHaptic, warnHaptic } from '@/lib/feel';
import { dayDate, plural, time } from '@/lib/format';
import {
  acceptSuggestion,
  addCohost,
  addGuest,
  cohostLink,
  deleteInvite,
  deleteNote,
  dropSuggestion,
  duplicateInvite,
  getInvite,
  headCount,
  hostRegistry,
  inviteLink,
  listAnswers,
  listCohosts,
  listNotes,
  noReplies,
  personalCodeFor,
  personalLink,
  postNote,
  removeCohost,
  removeGuest,
  setAlbumAllowed,
  setApproval,
  setCanceled,
  setCanInviteOthers,
  setGuestAnswer,
  setRepliesPaused,
  type Answer,
  type Cohost,
  type HostRegistry,
  type Invite,
  type Note,
  type Rsvp,
  saveHostPushToken,
} from '@/lib/invites';
import { prefLabel, prefSummary } from '@/lib/drink-prefs';
import { SafetySheet } from '@/features/safety/SafetySheet';
import { currentPushToken } from '@/lib/push';
import { useNow } from '@/lib/useNow';
import { useStore } from '@/state/store';
import { useQuery } from '@/state/useQuery';

type Tab = Answer | 'invited' | 'requests';
const TAB_LABEL: Record<Tab, string> = { going: 'Going', maybe: 'Maybe', invited: 'No reply', cant: 'Not going', requests: 'Requests' };
const ANSWERS = ['going', 'maybe', 'cant'] as const;
const ANSWER_LABEL: Record<Answer, string> = { going: 'Going', maybe: 'Maybe', cant: 'Not going' };
const ADD_ANSWERS = ['invited', 'going', 'maybe', 'cant'] as const;
const ADD_LABEL = { invited: 'No reply', going: 'Going', maybe: 'Maybe', cant: 'Not going' } as const;
const BRINGING = { none: '', bottle: '', mixers: 'Bringing mixers', ice: 'Bringing ice and cups' } as const;
const DAY_MS = 86_400_000;

const initials = (n: string) =>
  n
    .split(/\s+/)
    .map((w) => w[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();

function noteFor(r: Rsvp): string {
  const likes = r.drinks.length ? `Likes ${r.drinks.map(prefLabel).join(', ')}` : '';
  const bits = [r.plusOnes ? `+${r.plusOnes}` : '', r.kids ? plural(r.kids, 'kid') : '', BRINGING[r.bringing], likes, r.note ? `“${r.note}”` : '', r.addedByHost ? 'Added by you' : ''].filter(Boolean);
  return bits.join(' · ') || (r.answer === 'invited' ? 'Has not answered' : ANSWER_LABEL[r.answer]);
}

/**
 * "Who's coming": the registry card first (who brings what, and from which store), then guests by
 * answer, requests, cohosts, notes to everyone, and the invite's own controls.
 */
export default function Guests() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const party = useStore((s) => s.parties.find((p) => p.id === id));
  const profile = useStore((s) => s.profile);
  const mutate = useStore((s) => s.mutate);
  const local = useQuery(async (db) => ({ guests: await repo.listGuests(db, id), items: await repo.listItems(db, id), extras: await repo.listExtras(db, id) }), [id]);
  const [invite, setInvite] = useState<Invite | null>(null);
  const [answers, setAnswers] = useState<Rsvp[]>([]);
  const [reg, setReg] = useState<HostRegistry | null>(null);
  const [cohosts, setCohosts] = useState<Cohost[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [tab, setTab] = useState<Tab>('going');
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState('');
  const [posting, setPosting] = useState(false);
  const [guest, setGuest] = useState<Rsvp | null>(null);
  const [safety, setSafety] = useState<Rsvp | null>(null);
  const [editAnswer, setEditAnswer] = useState<Answer>('going');
  const [editPlus, setEditPlus] = useState(0);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newAnswer, setNewAnswer] = useState<(typeof ADD_ANSWERS)[number]>('invited');
  const [busy, setBusy] = useState(false);
  const now = useNow();
  const hostName = profile?.name?.trim() ?? '';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const inv = await getInvite(id);
      setInvite(inv);
      if (inv) {
        // Keep this phone's push token on the invite fresh (no prompt: only when already allowed).
        currentPushToken().then((tok) => (tok ? saveHostPushToken(inv.id, tok) : undefined)).catch(() => {});
        const [a, r, c, n] = await Promise.all([listAnswers(inv.id), inv.draft.registryOn ? hostRegistry(inv.id) : Promise.resolve(null), listCohosts(inv.id), listNotes(inv.id)]);
        setAnswers(a);
        setReg(r);
        setCohosts(c);
        setNotes(n);
      }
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

  const inv = invite;
  const link = inviteLink(inv.token);
  const approved = answers.filter((r) => r.approval === 'approved');
  const requests = answers.filter((r) => r.approval === 'pending');
  const waiting = noReplies(local?.guests ?? [], answers);
  const going = headCount(answers, 'going');
  const likes = prefSummary(answers);
  const days = Math.ceil((Date.parse(inv.draft.startsAt) - now) / DAY_MS);
  const tabs: Tab[] = ['going', 'maybe', 'invited', 'cant', ...(requests.length || inv.draft.approveGuests ? (['requests'] as const) : [])];
  const count = (t: Tab) => (t === 'requests' ? requests.length : t === 'invited' ? approved.filter((r) => r.answer === 'invited').length + waiting.length : approved.filter((r) => r.answer === t).length);
  const rows = tab === 'requests' ? requests : approved.filter((r) => r.answer === tab);
  const canceled = inv.status === 'canceled';
  const isCohost = (r: Rsvp) => cohosts.some((c) => c.rsvpId === r.id);

  async function run(work: () => Promise<unknown>, done?: string) {
    setBusy(true);
    try {
      await work();
      if (done) toast(done);
      successHaptic();
      await load();
    } catch (e) {
      warnHaptic();
      toast(e instanceof Error && e.message ? e.message : 'Could not do that. Try again.', 'warn');
    } finally {
      setBusy(false);
    }
  }

  async function openMessages(body: string) {
    try {
      await Linking.openURL(`sms:&body=${encodeURIComponent(body)}`);
      successHaptic();
    } catch {
      toast('Could not open Messages.', 'warn');
    }
  }

  function openGuest(r: Rsvp) {
    tapHaptic();
    setGuest(r);
    setEditAnswer(r.answer === 'invited' ? 'going' : r.answer);
    setEditPlus(r.plusOnes);
  }

  async function copyPersonal(r: Rsvp) {
    await run(async () => {
      const code = await personalCodeFor(r);
      await Clipboard.setStringAsync(personalLink(inv.token, code));
    }, `${r.name}'s own link is copied`);
  }

  function confirmRemove(r: Rsvp) {
    Alert.alert(`Remove ${r.name}?`, 'They come off the invite. Bottles they claimed go back on the list.', [
      { text: 'Keep', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => run(() => removeGuest(r.id), `${r.name} was removed`).then(() => setGuest(null)) },
    ]);
  }

  async function post() {
    const body = note.trim();
    if (!body) return;
    setPosting(true);
    try {
      await postNote(inv.id, body, 'note', hostName);
      successHaptic();
      toast('Posted on the invite');
      setNote('');
      setNotes(await listNotes(inv.id));
    } catch {
      warnHaptic();
      toast('Could not post. Try again.', 'warn');
    } finally {
      setPosting(false);
    }
  }

  async function emailNote() {
    const emails = answers.map((r) => r.email).filter((e): e is string => !!e);
    if (!emails.length) {
      toast('No guest left an email yet. Use Messages.', 'warn');
      return;
    }
    const url = `mailto:?bcc=${encodeURIComponent(emails.join(','))}&subject=${encodeURIComponent(inv.draft.title)}&body=${encodeURIComponent(`${note.trim()}\n\n${link}`)}`;
    await Linking.openURL(url).catch(() => toast('Could not open Mail.', 'warn'));
  }

  async function buyTheRest() {
    if (!reg) return;
    const open = reg.items.filter((i) => i.open > 0);
    if (!open.length) return;
    await mutate(async (db) => {
      for (const i of open) await repo.addRestock(db, { name: i.name, qty: i.open });
    });
    successHaptic();
    toast(`${plural(open.length, 'drink')} added to your Restock list`);
    router.push('/restock');
  }

  function confirmCancel() {
    Alert.alert(canceled ? 'Put the party back on?' : 'Cancel the party?', canceled ? 'Guests see it is back on and can answer again.' : 'Guests see it is canceled and can no longer answer. You can put it back on later.', [
      { text: 'Not now', style: 'cancel' },
      { text: canceled ? 'Put it back on' : 'Cancel party', style: canceled ? 'default' : 'destructive', onPress: () => run(() => setCanceled(inv.id, !canceled, hostName), canceled ? 'The party is back on' : 'The party is canceled') },
    ]);
  }

  function confirmDelete() {
    Alert.alert('Delete this invite forever?', 'The link stops working. Answers, notes, the registry and every album photo are deleted. This cannot be undone.', [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Delete forever',
        style: 'destructive',
        onPress: () =>
          run(async () => {
            await deleteInvite(inv.id);
            router.replace({ pathname: '/party/[id]', params: { id: party!.id } });
          }, 'Invite deleted'),
      },
    ]);
  }

  /** A new party a week later with the same invite: no guests, answers or photos come with it. */
  async function duplicate() {
    setBusy(true);
    try {
      const copy = await mutate((db) => repo.duplicateParty(db, party!.id));
      const p = copy ? useStore.getState().parties.find((x) => x.id === copy) : null;
      if (!p) throw new Error('Could not copy the party.');
      const items = await mutate((db) => repo.listItems(db, p.id));
      await duplicateInvite(inv, { ...p }, items, local?.extras ?? [], hostName);
      successHaptic();
      toast('Copied as a draft, a week later. No guests come with it.');
      router.push({ pathname: '/party/[id]/invite/edit', params: { id: p.id } });
    } catch (e) {
      warnHaptic();
      toast(e instanceof Error ? e.message : 'Could not copy it.', 'warn');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.brass} />}
      footer={<Button kind="secondary" icon="share" label="Invite more" onPress={() => router.push({ pathname: '/party/[id]/invite/send', params: { id: party.id } })} disabled={canceled} />}
    >
      <BackLink label="Party" />
      <View style={styles.head}>
        <Text variant="title" accessibilityRole="header" style={canceled ? styles.struck : undefined}>
          Who&apos;s coming
        </Text>
        <Text variant="secondary">
          {inv.draft.title} · {dayDate(inv.draft.startsAt)} · {time(inv.draft.startsAt)}
          {days > 0 ? ` · ${plural(days, 'day')} away` : ''}
        </Text>
        {canceled ? <Text variant="label" style={{ color: colors.brass }}>Canceled. Guests can&apos;t answer.</Text> : inv.draft.repliesPaused ? <Text variant="label" style={{ color: colors.brass }}>Replies are paused.</Text> : null}
      </View>

      {reg && reg.items.length ? (
        <Card>
          <Text variant="overline" style={{ color: colors.brass }}>Drink registry</Text>
          <Text variant="h2">{`${reg.covered} of ${reg.total} covered`}</Text>
          <View style={styles.track} accessible accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: reg.total, now: reg.covered }}>
            <View style={[styles.fill, { width: `${reg.total ? Math.round((reg.covered / reg.total) * 100) : 0}%` }]} />
          </View>
          {reg.items.map((i, n) => {
            const taps = [i.stores.totalwine ? `Total Wine ${i.stores.totalwine}` : '', i.stores.specs ? `Spec’s ${i.stores.specs}` : ''].filter(Boolean).join(' · ');
            const who = i.claims.map((c) => c.name).join(', ');
            return (
              <View key={i.id} style={[styles.row, n > 0 && styles.line]} accessible accessibilityLabel={`${i.name}. ${i.open ? `${i.open} still needed` : 'Covered'}.${who ? ` Bringing: ${who}.` : ''}${taps ? ` Store taps: ${taps}.` : ''}`}>
                <View style={{ flex: 1 }}>
                  <Text variant="body">{i.name}</Text>
                  <Text variant="caption">{[i.hostHas ? `You have ${i.hostHas}` : '', who ? `Bringing: ${who}` : '', taps ? `Opened ${taps}` : ''].filter(Boolean).join(' · ') || 'Nobody yet'}</Text>
                </View>
                <Text variant="label" style={{ color: i.open ? colors.champagne : colors.sage }}>{i.open ? `${i.open} open` : 'Covered'}</Text>
              </View>
            );
          })}
          {reg.items.some((i) => i.open > 0) ? <Button small label="Buy the rest" icon="bag" onPress={buyTheRest} /> : null}
          <Text variant="caption">Guests buy at the store. Drinkpicks never sells alcohol.</Text>
        </Card>
      ) : null}
      {reg?.suggestions.length ? (
        <>
          <SectionTitle title="Ideas from guests" />
          {reg.suggestions.map((s) => (
            <View key={s.id} style={styles.suggestion}>
              <View style={{ flex: 1 }}>
                <Text variant="body">{s.name}</Text>
                <Text variant="caption">{s.by ? `From ${s.by}` : 'From a guest'}</Text>
              </View>
              <Button small kind="secondary" label="Add" accessibilityLabel={`Add ${s.name} to the registry`} onPress={() => run(() => acceptSuggestion(s.id), `${s.name} is on the registry`)} />
              <Button small kind="ghost" label="No" accessibilityLabel={`Dismiss ${s.name}`} onPress={() => run(() => dropSuggestion(s.id))} />
            </View>
          ))}
        </>
      ) : null}

      <View style={styles.stats} accessibilityRole="tablist">
        {tabs.map((t) => {
          const on = tab === t;
          return (
            <Press key={t} onPress={() => setTab(t)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={`${TAB_LABEL[t]}, ${count(t)}`} style={[styles.stat, on && styles.statOn]}>
              <Text style={[styles.statNum, t === 'going' && { color: colors.champagne }]}>{count(t)}</Text>
              <Text variant="caption">{TAB_LABEL[t]}</Text>
            </Press>
          );
        })}
      </View>
      <Text variant="caption">{`${plural(going, 'person', 'people')} going with their extra guests. Plan drinks for ${going}.`}</Text>

      {likes.length ? (
        <Card>
          <Text variant="h3">What guests like</Text>
          <Text variant="caption">From guests who said Going or Maybe. Only you see this.</Text>
          <View style={styles.likes}>
            {likes.map((l) => (
              <View key={l.id} style={styles.like} accessible accessibilityLabel={`${l.label}: ${plural(l.count, 'guest')}`}>
                <Text variant="bodySm" style={{ color: colors.cream }}>{l.label}</Text>
                <Text variant="bodySm" style={{ color: colors.champagne }}>{l.count}</Text>
              </View>
            ))}
          </View>
        </Card>
      ) : null}

      <Card>
        {rows.map((r, i) => (
          <Press key={r.id} onPress={() => (tab === 'requests' ? undefined : openGuest(r))} accessibilityRole="button" accessibilityLabel={`${r.name}. ${noteFor(r)}.${isCohost(r) ? ' Cohost.' : ''}`} style={[styles.row, i > 0 && styles.line]}>
            <Avatar initials={initials(r.name)} size={36} />
            <View style={{ flex: 1 }}>
              <Text variant="h3">{r.name}{isCohost(r) ? ' · Cohost' : ''}</Text>
              <Text variant="caption">{noteFor(r)}</Text>
            </View>
            {tab === 'requests' ? (
              <View style={styles.actions}>
                <Button small label="Approve" onPress={() => run(() => setApproval(r.id, 'approved'), `${r.name} is in`)} />
                <Button small kind="ghost" label="Deny" onPress={() => run(() => setApproval(r.id, 'denied'))} />
              </View>
            ) : r.albumRequest && !r.albumAllowed ? (
              <Button small kind="secondary" label="Allow album" onPress={() => run(() => setAlbumAllowed(r.id, true))} />
            ) : null}
          </Press>
        ))}
        {tab === 'invited'
          ? waiting.map((n, i) => (
              <View key={`${n}-${i}`} style={[styles.row, (rows.length > 0 || i > 0) && styles.line]}>
                <Avatar initials={initials(n)} size={36} />
                <Text variant="body" style={{ flex: 1 }}>
                  {n}
                </Text>
                <Text variant="caption">On your list</Text>
              </View>
            ))
          : null}
        {!rows.length && !(tab === 'invited' && waiting.length) ? <Text variant="secondary">{tab === 'requests' ? 'No one is waiting.' : 'No one here yet.'}</Text> : null}
        {tab === 'invited' && count('invited') ? (
          <Button small label="Remind everyone who hasn't answered" onPress={() => openMessages(`Hey! Can you let me know if you're coming to ${inv.draft.title}? Tap to answer: ${link}`)} />
        ) : null}
      </Card>
      <Button small kind="ghost" icon="plus" label="Add someone" onPress={() => setAdding(true)} />

      {cohosts.length ? (
        <>
          <SectionTitle title={`Cohosts (${cohosts.length} of 5)`} />
          <Card>
            {cohosts.map((c, i) => (
              <View key={c.id} style={[styles.row, i > 0 && styles.line]}>
                <View style={{ flex: 1 }}>
                  <Text variant="body">{c.name}</Text>
                  <Text variant="caption">{c.joined ? 'Can edit details and invite people' : 'Has not opened the cohost link yet'}</Text>
                </View>
                {!c.joined ? <Button small kind="secondary" label="Copy link" onPress={() => Clipboard.setStringAsync(cohostLink(c.claimCode)).then(() => toast('Cohost link copied. Send it to them.'))} /> : null}
                <Button small kind="ghost" label="Remove" onPress={() => run(() => removeCohost(c.id))} />
              </View>
            ))}
          </Card>
        </>
      ) : null}

      <SectionTitle title="Send a note" />
      <Field placeholder="Starting at 9 now. Parking out back." value={note} onChangeText={setNote} maxLength={500} multiline style={styles.multi} accessibilityLabel="Note for everyone on the invite" />
      <View style={styles.actions}>
        <Button small label="Post on the invite" onPress={post} loading={posting} disabled={!note.trim()} />
        <Button small kind="secondary" label="Messages" disabled={!note.trim()} onPress={() => openMessages(`${note.trim()}\n${link}`)} />
        <Button small kind="secondary" label="Email" disabled={!note.trim()} onPress={emailNote} />
      </View>
      <Text variant="caption">Everyone on the invite sees notes, in the browser and in the app.</Text>
      {notes.map((n) => (
        <View key={n.id} style={styles.suggestion}>
          <View style={{ flex: 1 }}>
            <Text variant="bodySm">{n.body}</Text>
            <Text variant="captionSm">{`${n.authorName || 'You'} · ${dayDate(n.createdAt)}`}</Text>
          </View>
          <Button small kind="ghost" label="Delete" accessibilityLabel="Delete this note" onPress={() => run(() => deleteNote(n.id))} />
        </View>
      ))}

      <SectionTitle title="Invite" />
      <Group>
        <ToggleRow label="Pause replies" hint="Guests can look but not answer." value={inv.draft.repliesPaused} onChange={(on) => run(() => setRepliesPaused(inv.id, on))} last />
      </Group>
      <View style={styles.actions}>
        <Button small kind="secondary" icon="edit" label="Edit" onPress={() => router.push({ pathname: '/party/[id]/invite/edit', params: { id: party.id } })} />
        <Button small kind="secondary" icon="copy" label="Duplicate" onPress={duplicate} loading={busy} />
        <Button small kind="secondary" label={canceled ? 'Put back on' : 'Cancel party'} onPress={confirmCancel} />
      </View>
      <Button small kind="danger" icon="trash" label="Delete invite" onPress={confirmDelete} />

      <Sheet visible={!!guest} onClose={() => setGuest(null)} title={guest?.name ?? ''}>
        {guest ? (
          <>
            <Text variant="caption">{noteFor(guest)}</Text>
            <Segmented options={ANSWERS} value={editAnswer} onChange={setEditAnswer} labels={ANSWER_LABEL} />
            {editAnswer !== 'cant' ? <Stepper label="Extra guests" value={editPlus} onChange={setEditPlus} min={0} max={10} /> : null}
            <Button
              label="Save their answer"
              loading={busy}
              onPress={() => run(() => setGuestAnswer(guest.id, { answer: editAnswer, plusOnes: editAnswer === 'cant' ? 0 : editPlus }), `${guest.name}'s answer is saved. They'll see you changed it.`).then(() => setGuest(null))}
            />
            <Group>
              <ToggleRow label="Can invite others" hint="They see a button to share the invite." value={guest.canInviteOthers} onChange={(on) => run(() => setCanInviteOthers(guest.id, on)).then(() => setGuest({ ...guest, canInviteOthers: on }))} last />
            </Group>
            <Button kind="secondary" icon="copy" label="Copy their own link" onPress={() => copyPersonal(guest)} />
            {inv.isHost && guest.answer !== 'invited' && !isCohost(guest) && cohosts.length < 5 ? (
              <Button
                kind="secondary"
                icon="person"
                label="Make cohost"
                onPress={() =>
                  run(async () => {
                    const c = await addCohost(inv.id, guest);
                    await Clipboard.setStringAsync(cohostLink(c.claimCode));
                  }, `Cohost link copied. Send it to ${guest.name}.`).then(() => setGuest(null))
                }
              />
            ) : null}
            <Button kind="danger" label="Remove from invite" onPress={() => confirmRemove(guest)} />
            <Button kind="ghost" small icon="info" label="Report or block" onPress={() => { setSafety(guest); setGuest(null); }} />
          </>
        ) : null}
      </Sheet>

      <Sheet visible={adding} onClose={() => setAdding(false)} title="Add someone">
        <Text variant="secondary">Nothing is sent. Use this for people you asked in person.</Text>
        <Field label="Name" value={newName} onChangeText={setNewName} maxLength={60} autoCapitalize="words" autoFocus />
        <Segmented options={ADD_ANSWERS} value={newAnswer} onChange={setNewAnswer} labels={ADD_LABEL} />
        <Button
          label="Add"
          loading={busy}
          disabled={!newName.trim()}
          onPress={() =>
            run(() => addGuest(inv.id, newName, newAnswer), `${newName.trim()} is on the list`).then(() => {
              setNewName('');
              setAdding(false);
            })
          }
        />
      </Sheet>
      <SafetySheet
        visible={!!safety}
        onClose={() => setSafety(null)}
        what={safety?.name ?? 'Guest'}
        reportTarget={safety ? { kind: 'guest', id: safety.id } : undefined}
        blockLabel="Block from this invite"
        blockDone="Blocked. They can't answer again from that phone."
        onBlock={async () => {
          if (!safety) return;
          await setApproval(safety.id, 'denied');
          await load();
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: 6 },
  struck: { textDecorationLine: 'line-through' },
  stats: { flexDirection: 'row', gap: 8 },
  likes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  like: { flexDirection: 'row', gap: 6, alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.raised },
  stat: { flex: 1, minHeight: 64, borderRadius: 14, borderWidth: 1, borderColor: colors.raised, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', gap: 2 },
  statOn: { borderColor: colors.brass, backgroundColor: colors.iconTile },
  statNum: { fontSize: 24, lineHeight: 28, color: colors.cream, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  suggestion: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  multi: { minHeight: 72, textAlignVertical: 'top' },
  actions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.raised, overflow: 'hidden', marginVertical: 8 },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.brass },
});
