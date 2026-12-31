import { hasPromo, PROMO_NOTE } from '@/lib/no-promo';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Alert, Linking, Share, StyleSheet, View } from 'react-native';
import { Avatar } from '@/design/components/Avatar';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Chip, ChipRow } from '@/design/components/Chip';
import { Field } from '@/design/components/Field';
import { Glass } from '@/design/components/Glass';
import { InviteCover } from '@/design/components/InviteCover';
import { SectionTitle } from '@/design/components/Rows';
import { BackLink, Screen } from '@/design/components/Screen';
import { Segmented } from '@/design/components/Segmented';
import { Sheet } from '@/design/components/Sheet';
import { Stepper } from '@/design/components/Stepper';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { successHaptic, tapHaptic, warnHaptic } from '@/lib/feel';
import { weekday } from '@/lib/format';
import {
  adoptGuest,
  answerInvite,
  claimBottle,
  followInvite,
  InviteError,
  ITEM_RE,
  leaveInvite,
  openInvite,
  reportInvite,
  suggestDrink,
  TOKEN_RE,
  unclaimBottle,
  voteDrink,
  type GuestView,
  type Registry,
  type RegistryItem,
} from '@/lib/inviteGuest';
import { inviteLink, type Answer, type Bringing } from '@/lib/invites';
import { cleanPrefs, DRINK_PREFS, type DrinkPref } from '@/lib/drink-prefs';
import { addPartyToCalendar } from '@/lib/calendar';
import { FindAtStoreSheet } from '@/features/store/FindAtStoreSheet';
import { FIND_AT_A_STORE } from '@/lib/findAtStore';
import { ID_LINE, NO_SALE_LINE } from '@/lib/links';
import { cancelClaimReminder, cancelRsvpNudge, scheduleClaimReminder, scheduleRsvpNudge } from '@/lib/notifications';
import { pushPermission } from '@/lib/push';
import { useStore } from '@/state/store';
import { useNow } from '@/lib/useNow';
import { DrinkField } from '@/features/search/DrinkField';
import { PickedStoreCard } from '@/features/party/PickedStoreCard';
import { RideHome } from '@/features/party/RideHome';
import { LikedDrinks } from '@/features/party/LikedDrinks';
import { SafetySheet } from '@/features/safety/SafetySheet';

const ANSWERS = ['going', 'maybe', 'cant'] as const;
const ANSWER_LABEL: Record<Answer, string> = { going: 'Going', maybe: 'Maybe', cant: 'Not going' };
// Bottles come from the registry now, so "bringing" is only the extras.
const BRINGS = ['none', 'mixers', 'ice'] as const;
const BRING_LABEL: Record<Exclude<Bringing, 'bottle'>, string> = { none: 'Nothing else', mixers: 'Mixers', ice: 'Ice and cups' };

/** "Saturday, Dec 12 · 8 PM to 11 PM", in the party's own time zone. */
function whenLine(inv: GuestView['invite']): string {
  const tz = inv.time_zone || undefined;
  const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => {
    try {
      return new Date(iso).toLocaleString('en-US', { ...o, timeZone: tz });
    } catch {
      return new Date(iso).toLocaleString('en-US', o);
    }
  };
  const day = fmt(inv.starts_at, { weekday: 'long', month: 'short', day: 'numeric' });
  if (inv.all_day) return `${day} · All day`;
  const t = (iso: string) => fmt(iso, { hour: 'numeric', minute: '2-digit' }).replace(':00', '');
  return `${day} · ${t(inv.starts_at)}${inv.ends_at ? ` to ${t(inv.ends_at)}` : ''}`;
}

/**
 * An invite someone sent you, opened in the app. Answer here or on the web page: it's the same answer.
 * Claiming a bottle happens here: the link from the web page carries the bottle (?claim=…).
 */
export default function GuestInvite() {
  const params = useLocalSearchParams<{ token: string; claim?: string; e?: string; g?: string; welcome?: string; answer?: string }>();
  // The answer from a reminder's Going / Maybe / Can't button. Used once.
  const fromReminder = useRef<Answer | null>(params.answer === 'going' || params.answer === 'maybe' || params.answer === 'cant' ? params.answer : null);
  const t = (params.token ?? '').toLowerCase();
  const profile = useStore((s) => s.profile);
  const now = useNow();
  const [view, setView] = useState<GuestView | null>(null);
  const [problem, setProblem] = useState<string | null>(TOKEN_RE.test(t) ? null : 'This link is not complete. Ask the host to send it again.');
  const [welcome, setWelcome] = useState(!!params.claim || params.welcome === '1');
  const [sheet, setSheet] = useState(false);
  const [finding, setFinding] = useState<string | null>(null);
  const [answer, setAnswer] = useState<Answer>('going');
  const [name, setName] = useState('');
  const [plus, setPlus] = useState(0);
  const [kids, setKids] = useState(0);
  const [bring, setBring] = useState<Bringing>('none');
  const [drinks, setDrinks] = useState<DrinkPref[]>([]);
  const [safety, setSafety] = useState(false);
  const [note, setNote] = useState('');
  const [email, setEmail] = useState('');
  const [idea, setIdea] = useState('');
  const [sending, setSending] = useState(false);
  const [busyItem, setBusyItem] = useState<string | null>(null);
  // The bottle the link asked for. Claimed once, after the guest has answered.
  const first = params.claim && ITEM_RE.test(params.claim) ? params.claim : null;
  const pending = useRef<string | null>(first);
  const [pendingId, setPendingId] = useState<string | null>(first);
  const hold = useCallback((id: string | null) => {
    pending.current = id;
    setPendingId(id);
  }, []);
  const adopted = useRef(false);

  const applyRegistry = useCallback(
    (registry: Registry, current: GuestView) => {
      const next = { ...current, registry };
      setView(next);
      const mine = registry.items.filter((i) => i.mine > 0).map((i) => (i.mine > 1 ? `${i.mine} ${i.name}` : i.name));
      if (mine.length) scheduleClaimReminder(t, { title: current.invite.title, startsAt: current.invite.starts_at }, mine).catch(() => {});
      else cancelClaimReminder(t).catch(() => {});
    },
    [t, setView],
  );

  const claim = useCallback(
    async (item: RegistryItem, current: GuestView) => {
      setBusyItem(item.id);
      try {
        const registry = await claimBottle(t, item.id);
        successHaptic();
        toast(`You're bringing ${item.name}. ${current.invite.host_name || 'The host'} can see it.`);
        applyRegistry(registry, current);
      } catch (e) {
        warnHaptic();
        toast(e instanceof Error ? e.message : 'Could not claim it. Try again.', 'warn');
      } finally {
        setBusyItem(null);
      }
    },
    [t, applyRegistry],
  );

  const openSheet = useCallback(
    (a: Answer, current: GuestView) => {
      const me = current.me;
      setAnswer(a);
      setName(me?.name ?? profile?.name ?? '');
      setPlus(me?.plus_ones ?? 0);
      setKids(me?.kids ?? 0);
      setBring(me?.bringing === 'bottle' ? 'none' : (me?.bringing ?? 'none'));
      setDrinks(cleanPrefs(me?.drinks));
      setNote(me?.note ?? '');
      setEmail(me?.email ?? '');
      setSheet(true);
    },
    [profile?.name],
  );

  const load = useCallback(async () => {
    if (!TOKEN_RE.test(t)) return;
    try {
      if (!adopted.current) {
        adopted.current = true;
        await adoptGuest(t, { edit: params.e, personal: params.g });
      }
      const next = await openInvite(t);
      setView(next);
      setProblem(null);
      const open = next.invite.status === 'active' && !next.invite.replies_paused;
      if (open && (!next.me || next.me.answer === 'invited')) {
        scheduleRsvpNudge(t, { title: next.invite.title, startsAt: next.invite.starts_at, host: next.invite.host_name }).catch(() => {});
      } else cancelRsvpNudge(t).catch(() => {});
      if (fromReminder.current && open) {
        const a = fromReminder.current;
        fromReminder.current = null;
        openSheet(a, next);
        return;
      }
      // The bottle from the link: claim it now if the guest is in, or ask for an answer first.
      const want = pending.current && next.registry?.items.find((i) => i.id === pending.current);
      if (want && next.invite.status === 'active' && !next.invite.replies_paused) {
        const me = next.me;
        if (me && me.answer !== 'invited' && me.answer !== 'cant' && me.approval === 'approved') {
          hold(null);
          if (want.open > 0) await claim(want, next);
          else toast(`${want.name} is covered already. Pick another bottle below.`);
        } else if (!me || me.answer === 'invited') {
          openSheet('going', next);
        }
      }
    } catch (e) {
      if (e instanceof InviteError && e.body.need_email) setProblem('This host asks guests to confirm their email. Open the invite link in Safari to do that, then come back.');
      else setProblem(e instanceof InviteError && e.status === 404 ? 'This invite is closed. Ask the host for a new link.' : 'Could not open the invite. Check your connection.');
    }
  }, [t, params.e, params.g, claim, openSheet, hold, setView]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!view) {
    return (
      <Screen>
        <BackLink label="Back" />
        <Text variant="secondary">{problem ?? 'Opening the invite…'}</Text>
        {problem && TOKEN_RE.test(t) ? <Button kind="secondary" label="Try again" onPress={load} /> : null}
      </Screen>
    );
  }

  const inv = view.invite;
  const me = view.me;
  const replied = !!me && me.answer !== 'invited';
  const closed = inv.status === 'canceled' || inv.replies_paused;
  const reg = view.registry;
  const pendingItem = pendingId ? reg?.items.find((i) => i.id === pendingId) : null;

  // Right after Going or Maybe is when the reason is clear: the host may post a note or move the time.
  async function offerUpdates(host: string) {
    const state = await pushPermission();
    if (state === 'denied') return;
    if (state === 'granted') {
      followInvite(t).catch(() => {});
      return;
    }
    Alert.alert('Get party updates?', `We'll tell you when ${host || 'the host'} posts a note, changes the time or place, or cancels.`, [
      { text: 'Not now', style: 'cancel' },
      { text: 'Turn on', onPress: () => followInvite(t).then((on) => on && toast("You'll get updates for this party.")).catch(() => {}) },
    ]);
  }

  // Guests can pass the invite on (the host can turn this off per guest). It sends the shared link,
  // never this guest's own link. With Approve guests on, new people wait for the host.
  function shareOnward() {
    if (!view) return;
    const link = inviteLink(t);
    Share.share({ message: `${view.invite.title}: ${link}`, url: link }).catch(() => {});
  }

  async function send() {
    if (!view) return;
    if (!name.trim()) {
      toast('Add your name so the host knows who you are.', 'warn');
      return;
    }
    setSending(true);
    try {
      await answerInvite(t, { name, answer, plusOnes: plus, kids, bringing: bring, drinks, note, email });
      successHaptic();
      setSheet(false);
      if (answer === 'cant') hold(null);
      await load();
      if (answer !== 'cant') offerUpdates(view.invite.host_name);
    } catch (e) {
      warnHaptic();
      toast(e instanceof Error ? e.message : 'Could not send. Try again.', 'warn');
    } finally {
      setSending(false);
    }
  }

  async function leave() {
    setSending(true);
    try {
      await leaveInvite(t);
      await cancelClaimReminder(t);
      setSheet(false);
      toast('You left the invite. Your bottles went back on the list.');
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not leave. Try again.', 'warn');
    } finally {
      setSending(false);
    }
  }

  async function onClaim(item: RegistryItem) {
    if (!view) return;
    tapHaptic();
    if (!replied || me?.answer === 'cant') {
      hold(item.id);
      openSheet('going', view);
      return;
    }
    await claim(item, view);
  }

  async function onUnclaim(item: RegistryItem) {
    if (!view) return;
    setBusyItem(item.id);
    try {
      applyRegistry(await unclaimBottle(t, item.id), view);
      tapHaptic();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not give it back. Try again.', 'warn');
    } finally {
      setBusyItem(null);
    }
  }

  async function onVote(item: { id: string; voted: boolean }) {
    if (!view) return;
    try {
      applyRegistry(await voteDrink(t, item.id, !item.voted), view);
      tapHaptic();
    } catch {
      toast('Could not save the vote.', 'warn');
    }
  }

  async function onSuggest(name: string) {
    if (!view) return;
    if (hasPromo(name)) {
      toast(PROMO_NOTE, 'warn');
      return;
    }
    try {
      applyRegistry(await suggestDrink(t, name), view);
      setIdea('');
      successHaptic();
      toast('Sent to the host.');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not send it.', 'warn');
    }
  }

  const counts = [view.counts.going ? `${view.counts.going} going` : '', view.counts.maybe ? `${view.counts.maybe} maybe` : ''].filter(Boolean).join(' · ') || 'Be the first to answer.';
  const doneTitle = !me
    ? ''
    : me.approval === 'pending'
      ? `${inv.host_name || 'The host'} will look at your answer`
      : me.approval === 'denied'
        ? 'The host could not add you this time'
        : ({ going: `See you ${weekday(inv.starts_at)}`, maybe: 'Got it, maybe', cant: 'Thanks for answering', invited: 'You’re on the list' } as const)[me.answer];
  const going = view.guests.filter((g) => g.answer === 'going');
  const openLeft = reg ? reg.items.reduce((n, i) => n + i.open, 0) : 0;

  return (
    <Screen
      footer={
        closed ? null : (
          <Glass style={styles.bar} interactive>
            {ANSWERS.map((a) => (
              <Button
                key={a}
                small
                kind={me?.answer === a || (!replied && a === 'going') ? 'primary' : 'secondary'}
                label={ANSWER_LABEL[a]}
                onPress={() => {
                  tapHaptic();
                  openSheet(a, view);
                }}
                accessibilityLabel={me?.answer === a ? `${ANSWER_LABEL[a]}, your answer` : ANSWER_LABEL[a]}
                style={{ flex: 1 }}
              />
            ))}
          </Glass>
        )
      }
    >
      <BackLink label="Back" />

      {welcome ? (
        <Card tinted>
          <Text variant="overline" style={{ color: colors.brass }}>
            Welcome to Drinkpicks
          </Text>
          <Text variant="body">
            {pendingItem
              ? `${inv.host_name || 'Your host'} invited you. Answer once and your ${pendingItem.name} is held for you.`
              : `${inv.host_name || 'Your host'} invited you. Answer here, then claim a bottle to bring.`}
          </Text>
          <Button small kind="ghost" label="Got it" onPress={() => setWelcome(false)} />
        </Card>
      ) : null}

      {inv.status === 'canceled' ? <Text variant="label" style={styles.banner}>This party was canceled.</Text> : inv.replies_paused ? <Text variant="label" style={styles.banner}>{inv.host_name || 'The host'} paused replies for now.</Text> : null}

      <InviteCover
        cover={inv.cover_kind === 'upload' && !inv.cover_url ? 'classic' : inv.cover_kind}
        photoUri={inv.cover_url}
        value={inv.cover_value}
        canceled={inv.status === 'canceled'}
        title={inv.title}
        startsAt={inv.starts_at}
        place={[inv.place_label, inv.place_name].filter(Boolean).join(' · ')}
        overline={inv.host_name ? `${inv.host_name} invited you` : "You're invited"}
        height={340}
      />
      {inv.cover_alt ? <Text variant="captionSm" accessibilityElementsHidden>{inv.cover_alt}</Text> : null}

      <Text variant="body">{whenLine(inv)}</Text>
      {inv.forecast ? <Text variant="secondary">{`${inv.forecast.temp}°${inv.forecast.unit} · ${inv.forecast.short}`}</Text> : null}
      {inv.status !== 'canceled' && !inv.all_day ? <RideHome startsAt={inv.starts_at} now={now} /> : null}

      {me?.host_changed_at ? <Text variant="caption">{inv.host_name || 'The host'} changed your answer. Check it below.</Text> : null}

      {replied && me ? (
        <Card tinted>
          <Text variant="caption">Your answer</Text>
          <Text variant="h2">{doneTitle}</Text>
          {inv.address ? (
            <>
              <Text variant="body">{inv.address}</Text>
              <Button small kind="secondary" icon="pin" label="Directions" onPress={() => Linking.openURL(`https://maps.apple.com/?q=${encodeURIComponent(inv.address!)}`)} />
            </>
          ) : null}
          {me.answer === 'going' || me.answer === 'maybe' ? (
            <Button
              small
              kind="secondary"
              icon="calendar"
              label="Add to Calendar"
              onPress={() =>
                addPartyToCalendar({ title: inv.title, startsAt: inv.starts_at, endsAt: inv.ends_at, allDay: inv.all_day, place: inv.address ?? [inv.place_label, inv.place_name].filter(Boolean).join(', '), link: inviteLink(t) })
                  .then((saved) => saved && toast('Added to your calendar'))
                  .catch(() => toast('Could not open Calendar.', 'warn'))
              }
            />
          ) : null}
          {!closed && me.answer !== 'cant' && me.can_invite_others !== false ? (
            <Button small kind="secondary" icon="share" label="Invite a friend" onPress={shareOnward} accessibilityHint="Shares the invite link. The host sees who answers." />
          ) : null}
          {!closed ? <Button small kind="secondary" label="Change my answer" onPress={() => openSheet(me.answer === 'invited' ? 'going' : me.answer, view)} /> : null}
        </Card>
      ) : null}

      <View style={styles.people}>
        {going.slice(0, 5).map((f, i) => (
          <View key={`${f.ini}-${i}`} style={i > 0 ? { marginLeft: -8 } : undefined}>
            <Avatar initials={f.ini} size={32} />
          </View>
        ))}
        <Text variant="secondary" style={{ flex: 1 }}>
          {counts}
        </Text>
      </View>
      {inv.description ? <Text variant="body">{inv.description}</Text> : null}
      {inv.has_address && !inv.address ? <Text variant="caption">The address shows after you answer Going or Maybe.</Text> : null}

      {view.notes.length ? (
        <>
          <SectionTitle title="From the host" />
          {view.notes.map((m) => (
            <Card key={m.created_at}>
              <Text variant="body">{m.body}</Text>
              <Text variant="captionSm">{m.author_name || inv.host_name}</Text>
            </Card>
          ))}
        </>
      ) : null}

      {view.store ? (
        <PickedStoreCard
          store={view.store}
          mine={(reg?.items ?? []).filter((d) => d.mine > 0).map((d) => ({ name: d.name, qty: d.mine, cents: view.store!.prices[d.id] ?? null }))}
        />
      ) : null}

      {reg && reg.items.length ? (
        <>
          <SectionTitle title="Drinks to bring" />
          <Card>
            <Text variant="label">{`${reg.covered} of ${reg.total} covered`}</Text>
            <View style={styles.track} accessible accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: reg.total, now: reg.covered }}>
              <View style={[styles.fill, { width: `${reg.total ? Math.round((reg.covered / reg.total) * 100) : 0}%` }]} />
            </View>
            <Text variant="caption">{openLeft ? (view.store ? `Tap Claim to bring one. Buy it at ${view.store.name} and bring it to the party.` : 'Tap Claim to bring one. Pick it up at a store near you and bring it to the party.') : 'Every bottle is covered. Thank you!'}</Text>
            {reg.items.map((d) => (
              <View key={d.id} style={[styles.item, styles.line]}>
                <View style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text variant="body">{d.name}</Text>
                    <Text variant="caption">
                      {[d.open ? `${d.open} still needed` : 'Covered', d.claimers.length ? `Bringing: ${d.claimers.join(', ')}` : ''].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                  <Button small kind={d.voted ? 'primary' : 'ghost'} label={`${d.voted ? '♥' : '♡'} ${d.votes}`} accessibilityLabel={`${d.voted ? 'Take back your vote for' : 'Vote for'} ${d.name}. ${d.votes} ${d.votes === 1 ? 'vote' : 'votes'}.`} onPress={() => onVote(d)} />
                  {d.open > 0 && !closed ? <Button small label="Claim" loading={busyItem === d.id} onPress={() => onClaim(d)} accessibilityLabel={`Claim one ${d.name}`} /> : null}
                </View>
                {d.mine > 0 ? (
                  <View style={styles.mine}>
                    <Text variant="label" style={{ color: colors.brass }}>{d.mine > 1 ? `You're bringing ${d.mine}` : "You're bringing 1"}</Text>
                    {view.store ? null : <Button small kind="ghost" label={FIND_AT_A_STORE} onPress={() => setFinding(d.name)} accessibilityLabel={`Find ${d.name} at a store`} />}
                    <Button small kind="ghost" label="Give 1 back" loading={busyItem === d.id} onPress={() => onUnclaim(d)} accessibilityLabel={`Give one ${d.name} back`} />
                  </View>
                ) : null}
              </View>
            ))}
          </Card>
          {reg.suggestions.length ? (
            <>
              <SectionTitle title="Ideas from guests" />
              <Card>
                {reg.suggestions.map((s, i) => (
                  <View key={s.id} style={[styles.row, i > 0 && styles.line]}>
                    <View style={{ flex: 1 }}>
                      <Text variant="body">{s.name}</Text>
                      <Text variant="caption">{`From ${s.by}`}</Text>
                    </View>
                    <Button small kind={s.voted ? 'primary' : 'ghost'} label={`${s.voted ? '♥' : '♡'} ${s.votes}`} accessibilityLabel={`${s.voted ? 'Take back your vote for' : 'Vote for'} ${s.name}`} onPress={() => onVote(s)} />
                  </View>
                ))}
              </Card>
            </>
          ) : null}
          {!closed ? (
            <DrinkField label="Suggest a drink" value={idea} onChangeText={setIdea} placeholder="Like a rosé or a mezcal" returnKeyType="send" onAdd={onSuggest} />
          ) : null}
          <Text variant="caption">{`${NO_SALE_LINE} ${ID_LINE} Please drink responsibly.`}</Text>
        </>
      ) : null}

      {inv.status !== 'canceled' && me?.answer === 'going' && Date.parse(inv.starts_at) < now ? (
        <LikedDrinks drinks={[...new Set((reg?.items ?? []).map((d) => d.name))]} party={inv.title} date={inv.starts_at} />
      ) : null}

      {inv.chip_in_links.length ? <Text variant="caption">The host added Chip in links for extras like ice and snacks. Open the full invite to see them.</Text> : null}
      {inv.playlist ? <Button kind="secondary" label={inv.playlist.title} onPress={() => Linking.openURL(inv.playlist!.url)} /> : null}
      <Button kind="ghost" label="See the full invite (album, polls, links)" onPress={() => Linking.openURL(inviteLink(t))} />
      <Button kind="ghost" small icon="info" label="Report this invite" onPress={() => setSafety(true)} accessibilityHint="Tell the Drinkpicks team about spam or abuse" />
      <SafetySheet visible={safety} onClose={() => setSafety(false)} what={inv.title || 'This invite'} onReport={(reason, note) => reportInvite(t, reason, note)} />

      <FindAtStoreSheet name={finding} where="invite" onClose={() => setFinding(null)} />

      <Sheet visible={sheet} onClose={() => setSheet(false)} title={replied ? 'Change your answer' : 'Your answer'}>
        {pendingItem && answer !== 'cant' ? <Text variant="caption">{`After you send this, your ${pendingItem.name} is held for you.`}</Text> : null}
        <Segmented options={ANSWERS} value={answer} onChange={setAnswer} labels={ANSWER_LABEL} />
        <Field label="Your name" value={name} onChangeText={setName} maxLength={60} autoComplete="name" placeholder="First and last name" />
        {answer !== 'cant' ? (
          <>
            {inv.extra_guests_max > 0 ? <Stepper label="Extra guests" value={plus} onChange={setPlus} min={0} max={inv.extra_guests_max} /> : null}
            {inv.ask_kids ? <Stepper label="Kids" value={kids} onChange={setKids} min={0} max={20} /> : null}
            <Text variant="caption">Bringing anything else?</Text>
            <ChipRow options={BRINGS} value={bring === 'bottle' ? 'none' : bring} onChange={setBring} labels={BRING_LABEL} scroll={false} />
            <Text variant="caption">What do you like to drink? Pick any. Only the host sees this.</Text>
            <View style={styles.prefs}>
              {DRINK_PREFS.map((d) => {
                const on = drinks.includes(d.id);
                return (
                  <Chip
                    key={d.id}
                    label={d.label}
                    selected={on}
                    accessibilityLabel={`${d.label}, ${on ? 'picked' : 'not picked'}`}
                    onPress={() => {
                      tapHaptic();
                      setDrinks((cur) => (cur.includes(d.id) ? cur.filter((x) => x !== d.id) : cleanPrefs([...cur, d.id])));
                    }}
                  />
                );
              })}
            </View>
          </>
        ) : null}
        <Field label="Note (others on the invite see it)" value={note} onChangeText={setNote} maxLength={200} placeholder="Can't wait!" />
        <Field label="Email (optional, for notes from the host)" value={email} onChangeText={setEmail} maxLength={200} autoComplete="email" keyboardType="email-address" autoCapitalize="none" />
        <Button label="Send my answer" onPress={send} loading={sending} />
        {replied ? <Button kind="danger" label="Leave this invite" onPress={leave} disabled={sending} /> : null}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', gap: 8, padding: 8 },
  prefs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  banner: { color: colors.brass, textAlign: 'center' },
  people: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
  item: { paddingVertical: 4 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  mine: { gap: 6, paddingBottom: 8 },
  buyRow: { flexDirection: 'row', gap: 8 },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.raised, overflow: 'hidden', marginVertical: 8 },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.brass },
});
