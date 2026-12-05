import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import * as repo from '@/data/repos';
import { Button } from '@/design/components/Button';
import { Chip } from '@/design/components/Chip';
import { Field } from '@/design/components/Field';
import { InviteCover } from '@/design/components/InviteCover';
import { Group, SectionTitle } from '@/design/components/Rows';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { ToggleRow } from '@/design/components/Toggle';
import { colors } from '@/design/tokens';
import { isSignedIn, NeedsAccount } from '@/lib/community';
import { tapHaptic, warnHaptic } from '@/lib/feel';
import { dayDate, plural } from '@/lib/format';
import { draftFromParty, draftProblems, getInvite, isAppleMusicLink, saveInvite, type CoverKind, type InviteDraft } from '@/lib/invites';
import { useStore } from '@/state/store';
import { useQuery } from '@/state/useQuery';

const COVERS: { id: CoverKind; label: string }[] = [
  { id: 'party', label: 'Party' },
  { id: 'bar', label: 'Your bar' },
  { id: 'classic', label: 'Classic' },
  { id: 'upload', label: 'Your photo' },
];
const ACTIVITY_IDEAS = ['Spades', 'Dominoes', 'Karaoke', 'Cards', 'Movie', 'Dancing'];
const HOURS = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23];
const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;
const DAY_MS = 86_400_000;

// The draft lives here while the host signs in or steps back from Preview, so nothing typed is lost.
const drafts = new Map<string, InviteDraft>();

/** "Make the invite": background, name, date, place, description and the optional parts. */
export default function MakeInvite() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const party = useStore((s) => s.parties.find((p) => p.id === id));
  const profile = useStore((s) => s.profile);
  const data = useQuery(async (db) => ({ items: await repo.listItems(db, id), extras: await repo.listExtras(db, id) }), [id]);
  const items = useMemo(() => data?.items ?? [], [data]);
  const extras = useMemo(() => data?.extras ?? [], [data]);
  const [d, setD] = useState<InviteDraft | null>(() => drafts.get(id) ?? null);
  const [saving, setSaving] = useState(false);
  const [activity, setActivity] = useState('');
  const [musicOn, setMusicOn] = useState<boolean | null>(null);

  // Start from the saved invite if there is one, else from the party.
  useEffect(() => {
    if (d || !party || !data) return;
    (async () => {
      const saved = (await isSignedIn()) ? await getInvite(party.id).catch(() => null) : null;
      setD(saved?.draft ?? draftFromParty(party, items, extras));
    })();
  }, [d, party, data, items, extras]);
  useEffect(() => {
    if (d) drafts.set(id, d);
  }, [d, id]);
  const music = musicOn ?? (d ? d.playlistUrl !== '' : false);

  if (!party || !party.isMine) {
    return (
      <Screen>
        <BackLink label="Party" />
        <Text variant="secondary">Only the host can make the invite.</Text>
      </Screen>
    );
  }
  if (!d) {
    return (
      <Screen>
        <BackLink label="Back" />
        <Text variant="secondary">Getting your invite ready…</Text>
      </Screen>
    );
  }

  const set = (patch: Partial<InviteDraft>) => setD((old) => (old ? { ...old, ...patch } : old));
  const start = new Date(d.startsAt);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Array.from({ length: 60 }, (_, n) => new Date(today.getTime() + n * DAY_MS));
  const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  function pickDay(day: Date) {
    const next = new Date(day);
    next.setHours(start.getHours(), start.getMinutes(), 0, 0);
    set({ startsAt: next.toISOString() });
  }
  function pickHour(h: number) {
    const next = new Date(start);
    next.setHours(h, 0, 0, 0);
    set({ startsAt: next.toISOString() });
  }

  async function pickCover(kind: CoverKind) {
    tapHaptic();
    if (kind !== 'upload') return set({ cover: kind });
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, allowsEditing: true, aspect: [3, 4] });
    const uri = res.canceled ? null : res.assets[0]?.uri;
    if (uri) set({ cover: 'upload', coverUri: uri });
  }

  function addActivity(label: string) {
    const v = label.trim();
    if (!v || d!.activities.some((a) => a.toLowerCase() === v.toLowerCase()) || d!.activities.length >= 8) return;
    set({ activities: [...d!.activities, v.slice(0, 40)] });
    setActivity('');
  }

  async function next() {
    const problems = draftProblems(d!);
    if (problems.length) {
      warnHaptic();
      toast(problems[0], 'warn');
      return;
    }
    if (!(await isSignedIn())) {
      router.push('/sign-in');
      return;
    }
    setSaving(true);
    try {
      const saved = await saveInvite(party!, items, extras, d!, profile?.name ?? '');
      setD(saved.draft);
      router.push({ pathname: '/party/[id]/invite/send', params: { id: party!.id } });
    } catch (e) {
      warnHaptic();
      toast(e instanceof NeedsAccount ? 'Sign in to send invites.' : 'Could not save the invite. Check your connection and try again.', 'warn');
    } finally {
      setSaving(false);
    }
  }

  const coverPhoto = d.cover === 'upload' ? d.coverUri : null;
  const poll = d.poll;

  return (
    <Screen footer={<Button label="Preview and send" onPress={next} loading={saving} />}>
      <BackLink label="Back" />
      <Text variant="title" accessibilityRole="header">
        Make the invite
      </Text>

      <InviteCover cover={d.cover} photoUri={coverPhoto} title={d.title} startsAt={d.startsAt} place={d.placeName} height={300} />
      {d.cover === 'upload' && !d.coverUri && d.coverPath ? <Text variant="caption">Your photo is saved. Tap Your photo to pick a different one.</Text> : null}

      <SectionTitle title="Background" />
      <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel="Background">
        {COVERS.map((c) => (
          <Chip key={c.id} label={c.label} selected={d.cover === c.id} onPress={() => pickCover(c.id)} />
        ))}
      </View>

      <Field label="Invite name" value={d.title} onChangeText={(title) => set({ title })} maxLength={80} />

      <SectionTitle title="Day" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {days.map((day) => (
          <Chip key={day.toDateString()} label={sameDay(day, today) ? 'Today' : dayDate(day)} selected={sameDay(day, start)} onPress={() => pickDay(day)} />
        ))}
      </ScrollView>
      <SectionTitle title="Time" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {HOURS.map((h) => (
          <Chip key={h} label={hourLabel(h)} selected={start.getHours() === h} onPress={() => pickHour(h)} />
        ))}
      </ScrollView>

      <Field label="Where" placeholder="Glen's place, Dallas" value={d.placeName} onChangeText={(placeName) => set({ placeName })} maxLength={80} hint="Everyone with the link sees this." />
      <Field
        label="Address"
        placeholder="Street, apartment, gate code"
        value={d.address}
        onChangeText={(address) => set({ address })}
        maxLength={200}
        textContentType="fullStreetAddress"
        hint="Only shows to guests after they say Going or Maybe."
      />
      <Field label="Description" placeholder="Spades, dominoes and good drinks." value={d.description} onChangeText={(description) => set({ description })} maxLength={600} multiline style={styles.multi} />

      <SectionTitle title="Add to your invite" />
      <Group>
        <ToggleRow
          label="Drink list"
          hint={items.length ? `${plural(items.length, 'drink')} from your party. Guests vote and say what they'll bring.` : 'Add drinks to the party first.'}
          value={d.showDrinks && items.length > 0}
          onChange={(showDrinks) => items.length && set({ showDrinks })}
        />
        <ToggleRow
          label="Chip in"
          hint={extras.length ? 'From your Extras: food, ice, mixers, cups. Never drinks.' : 'Add Extras on the party first (food, ice, cups).'}
          value={d.chipIn && extras.length > 0}
          onChange={(chipIn) => extras.length && set({ chipIn })}
        />
        <ToggleRow label="Shared album" hint="Opens on the day. Everyone going adds photos." value={d.albumOn} onChange={(albumOn) => set({ albumOn })} />
        <ToggleRow label="Playlist" hint="Paste an Apple Music playlist link." value={music} onChange={(on) => { setMusicOn(on); if (!on) set({ playlistUrl: '', playlistTitle: '' }); }} />
        <ToggleRow label="Vote on activities" hint="Spades, dominoes, karaoke." value={d.activities.length > 0 || activity !== ''} onChange={(on) => (on ? addActivity(ACTIVITY_IDEAS[0]) : set({ activities: [] }))} />
        <ToggleRow label="Poll" hint="Ask guests one question." value={!!poll} onChange={(on) => set({ poll: on ? { question: '', options: ['', ''] } : null })} />
        <ToggleRow label="Links" hint="Dress code, parking, registry." value={d.links.length > 0} onChange={(on) => set({ links: on ? [{ label: '', url: '' }] : [] })} />
        <ToggleRow label="Plus-ones" hint="Each guest can bring 1 person." value={d.plusOnes === 1} onChange={(on) => set({ plusOnes: on ? 1 : 0 })} last />
      </Group>

      {music ? (
        <View style={styles.block}>
          <Field
            label="Apple Music playlist link"
            placeholder="https://music.apple.com/…"
            value={d.playlistUrl}
            onChangeText={(playlistUrl) => set({ playlistUrl: playlistUrl.trim() })}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            hint={d.playlistUrl.trim() && !isAppleMusicLink(d.playlistUrl) ? 'This must be a music.apple.com link.' : 'In Apple Music: the playlist, then Share, then Copy Link.'}
          />
          <Field label="Playlist name" placeholder="Game Night Mix" value={d.playlistTitle} onChangeText={(playlistTitle) => set({ playlistTitle })} maxLength={80} />
        </View>
      ) : null}

      {d.activities.length ? (
        <View style={styles.block}>
          <Text variant="label">Activities guests vote on</Text>
          <View style={styles.wrap}>
            {d.activities.map((a) => (
              <Chip key={a} label={`${a}  ✕`} selected accessibilityLabel={`Remove ${a}`} onPress={() => set({ activities: d.activities.filter((x) => x !== a) })} />
            ))}
          </View>
          <View style={styles.wrap}>
            {ACTIVITY_IDEAS.filter((x) => !d.activities.includes(x)).map((x) => (
              <Chip key={x} label={`+ ${x}`} accessibilityLabel={`Add ${x}`} onPress={() => addActivity(x)} />
            ))}
          </View>
          <Field placeholder="Add your own" value={activity} onChangeText={setActivity} onSubmitEditing={() => addActivity(activity)} returnKeyType="done" maxLength={40} accessibilityLabel="Add an activity" />
        </View>
      ) : null}

      {poll ? (
        <View style={styles.block}>
          <Field label="Poll question" placeholder="What should we eat?" value={poll.question} onChangeText={(question) => set({ poll: { ...poll, question } })} maxLength={120} />
          {poll.options.map((o, i) => (
            <Field
              key={i}
              placeholder={`Answer ${i + 1}`}
              value={o}
              onChangeText={(v) => set({ poll: { ...poll, options: poll.options.map((x, j) => (j === i ? v : x)) } })}
              maxLength={60}
              accessibilityLabel={`Poll answer ${i + 1}`}
            />
          ))}
          {poll.options.length < 4 ? <Button small kind="ghost" icon="plus" label="Add an answer" onPress={() => set({ poll: { ...poll, options: [...poll.options, ''] } })} /> : null}
        </View>
      ) : null}

      {d.links.length ? (
        <View style={styles.block}>
          {d.links.map((l, i) => (
            <View key={i} style={styles.block}>
              <Field label={`Link ${i + 1}`} placeholder="Parking" value={l.label} onChangeText={(label) => set({ links: d.links.map((x, j) => (j === i ? { ...x, label } : x)) })} maxLength={40} />
              <Field
                placeholder="https://…"
                value={l.url}
                onChangeText={(url) => set({ links: d.links.map((x, j) => (j === i ? { ...x, url } : x)) })}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                accessibilityLabel={`Link ${i + 1} address`}
              />
            </View>
          ))}
          {d.links.length < 3 ? <Button small kind="ghost" icon="plus" label="Add a link" onPress={() => set({ links: [...d.links, { label: '', url: '' }] })} /> : null}
        </View>
      ) : null}

      <Text variant="caption" style={{ color: colors.dust }}>
        Guests answer in their browser. They don&apos;t need the app or an account.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chips: { gap: 8, paddingRight: 20 },
  multi: { minHeight: 88, textAlignVertical: 'top' },
  block: { gap: 10 },
});
