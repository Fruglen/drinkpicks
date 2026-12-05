import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { Avatar } from '@/design/components/Avatar';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { ChipRow } from '@/design/components/Chip';
import { Field } from '@/design/components/Field';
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
import { dayDate, time, weekday } from '@/lib/format';
import { answerInvite, InviteError, openInvite, TOKEN_RE, voteDrink, type GuestView } from '@/lib/inviteGuest';
import { inviteLink, type Answer, type Bringing } from '@/lib/invites';
import { useStore } from '@/state/store';

const ANSWERS = ['going', 'maybe', 'cant'] as const;
const ANSWER_LABEL: Record<Answer, string> = { going: 'Going', maybe: 'Maybe', cant: "Can't go" };
const BRINGS = ['none', 'bottle', 'mixers', 'ice'] as const;
const BRING_LABEL: Record<Bringing, string> = { none: 'Just me', bottle: 'A bottle', mixers: 'Mixers', ice: 'Ice and cups' };

/** An invite someone sent you, opened in the app. Answer here or on the web page: it's the same answer. */
export default function GuestInvite() {
  const { token = '' } = useLocalSearchParams<{ token: string }>();
  const t = token.toLowerCase();
  const profile = useStore((s) => s.profile);
  const [view, setView] = useState<GuestView | null>(null);
  const [problem, setProblem] = useState<string | null>(TOKEN_RE.test(t) ? null : 'This link is not complete. Ask the host to send it again.');
  const [sheet, setSheet] = useState(false);
  const [answer, setAnswer] = useState<Answer>('going');
  const [name, setName] = useState('');
  const [plus, setPlus] = useState(0);
  const [bring, setBring] = useState<Bringing>('none');
  const [suggest, setSuggest] = useState('');
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    if (!TOKEN_RE.test(t)) return;
    try {
      const next = await openInvite(t);
      setView(next);
      setProblem(null);
    } catch (e) {
      setProblem(e instanceof InviteError && e.status === 404 ? 'This invite is closed. Ask the host for a new link.' : 'Could not open the invite. Check your connection.');
    }
  }, [t, setView]);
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

  function openSheet(a: Answer) {
    tapHaptic();
    setAnswer(a);
    setName(me?.name ?? profile?.name ?? '');
    setPlus(me?.plus_ones ?? 0);
    setBring(me?.bringing ?? 'none');
    setSuggest(me?.suggestion ?? '');
    setSheet(true);
  }

  async function send() {
    if (!name.trim()) {
      toast('Add your name so the host knows who you are.', 'warn');
      return;
    }
    setSending(true);
    try {
      await answerInvite(t, { name, answer, plusOnes: plus, bringing: bring, suggestion: suggest, note: '' });
      successHaptic();
      setSheet(false);
      await load();
    } catch (e) {
      warnHaptic();
      toast(e instanceof Error ? e.message : 'Could not send. Try again.', 'warn');
    } finally {
      setSending(false);
    }
  }

  async function vote(id: string, on: boolean) {
    try {
      await voteDrink(t, id, on);
      tapHaptic();
      await load();
    } catch {
      toast('Could not save the vote.', 'warn');
    }
  }

  const doneTitle = me ? { going: `See you ${weekday(inv.starts_at)}`, maybe: 'Got it, maybe', cant: 'Thanks for answering' }[me.answer] : '';
  const counts = view.counts.going || view.counts.maybe ? `${view.counts.going} going${view.counts.maybe ? ` · ${view.counts.maybe} maybe` : ''}` : 'Be the first to answer.';

  return (
    <Screen
      footer={
        <View style={styles.answers}>
          {ANSWERS.map((a) => (
            <Button key={a} small kind={a === 'going' ? 'primary' : 'secondary'} label={ANSWER_LABEL[a]} onPress={() => openSheet(a)} accessibilityLabel={me?.answer === a ? `${ANSWER_LABEL[a]}, your answer` : ANSWER_LABEL[a]} style={{ flex: 1 }} />
          ))}
        </View>
      }
    >
      <BackLink label="Back" />
      <InviteCover
        cover={inv.cover_kind === 'upload' && !inv.cover_url ? 'classic' : inv.cover_kind}
        photoUri={inv.cover_url}
        title={inv.title}
        startsAt={inv.starts_at}
        place={inv.place_name}
        overline={inv.host_name ? `${inv.host_name} invited you` : "You're invited"}
        height={340}
      />

      {me ? (
        <Card tinted>
          <Text variant="caption">Your answer</Text>
          <Text variant="h2">{doneTitle}</Text>
          {inv.address ? (
            <>
              <Text variant="body">{inv.address}</Text>
              <Button small kind="secondary" icon="pin" label="Directions" onPress={() => Linking.openURL(`https://maps.apple.com/?q=${encodeURIComponent(inv.address!)}`)} />
            </>
          ) : null}
          <Button small kind="secondary" label="Change my answer" onPress={() => openSheet(me.answer)} />
        </Card>
      ) : null}

      <View style={styles.people}>
        {view.faces.slice(0, 5).map((f, i) => (
          <View key={`${f.ini}-${i}`} style={i > 0 ? { marginLeft: -8 } : undefined}>
            <Avatar initials={f.ini} size={32} />
          </View>
        ))}
        <Text variant="secondary" style={{ flex: 1 }}>
          {counts}
        </Text>
      </View>
      <Text variant="secondary">
        {dayDate(inv.starts_at)} · {time(inv.starts_at)} · {inv.place_name}
      </Text>
      {inv.description ? <Text variant="body">{inv.description}</Text> : null}
      {inv.has_address && !inv.address ? <Text variant="caption">The address shows after you answer Going or Maybe.</Text> : null}

      {view.messages.length ? (
        <>
          <SectionTitle title="From the host" />
          {view.messages.map((m) => (
            <Card key={m.created_at}>
              <Text variant="body">{m.body}</Text>
            </Card>
          ))}
        </>
      ) : null}

      {view.drinks.length ? (
        <>
          <SectionTitle title="Drinks" />
          <Card>
            {view.drinks.map((d, i) => (
              <View key={d.id} style={[styles.row, i > 0 && styles.line]}>
                <View style={{ flex: 1 }}>
                  <Text variant="body">{d.name}</Text>
                  <Text variant="caption">{[d.qty > 1 ? `${d.qty}${d.unit ? ` ${d.unit}` : ''}` : '', d.category ?? '', d.covered ? 'Covered' : ''].filter(Boolean).join(' · ')}</Text>
                </View>
                <Button
                  small
                  kind={d.voted ? 'primary' : 'secondary'}
                  label={`${d.voted ? '♥' : '♡'} ${d.votes}`}
                  accessibilityLabel={`${d.voted ? 'Take back your vote for' : 'Vote for'} ${d.name}. ${d.votes} ${d.votes === 1 ? 'vote' : 'votes'}.`}
                  onPress={() => vote(d.id, !d.voted)}
                />
              </View>
            ))}
          </Card>
          <Text variant="caption">Please drink responsibly.</Text>
        </>
      ) : null}

      {inv.playlist ? <Button kind="secondary" label={inv.playlist.title} onPress={() => Linking.openURL(inv.playlist!.url)} /> : null}
      <Button kind="ghost" label="See the full invite (album, polls, links)" onPress={() => Linking.openURL(inviteLink(t))} />

      <Sheet visible={sheet} onClose={() => setSheet(false)} title={me ? 'Change your answer' : 'Your answer'}>
        <Segmented options={ANSWERS} value={answer} onChange={setAnswer} labels={ANSWER_LABEL} />
        <Field label="Your name" value={name} onChangeText={setName} maxLength={60} autoComplete="name" placeholder="First and last name" />
        {answer !== 'cant' ? (
          <>
            {inv.plus_ones > 0 ? <Stepper label="Plus-one" value={plus} onChange={setPlus} min={0} max={inv.plus_ones} /> : null}
            <Text variant="caption">Bringing anything?</Text>
            <ChipRow options={BRINGS} value={bring} onChange={setBring} labels={BRING_LABEL} scroll={false} />
            <Field label="Suggest a drink (optional)" value={suggest} onChangeText={setSuggest} maxLength={80} />
          </>
        ) : null}
        <Button label="Send my answer" onPress={send} loading={sending} />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  answers: { flexDirection: 'row', gap: 8 },
  people: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
});
