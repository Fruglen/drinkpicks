import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import * as repo from '@/data/repos';
import type { PayApp } from '@/data/types';
import { Button } from '@/design/components/Button';
import { Chip } from '@/design/components/Chip';
import { Field } from '@/design/components/Field';
import { COVER_COLORS, InviteCover, type CoverColor } from '@/design/components/InviteCover';
import { Press } from '@/design/components/Press';
import { Group, SectionTitle } from '@/design/components/Rows';
import { BackLink, Screen } from '@/design/components/Screen';
import { Segmented } from '@/design/components/Segmented';
import { Stepper } from '@/design/components/Stepper';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { ToggleRow } from '@/design/components/Toggle';
import { colors } from '@/design/tokens';
import { isSignedIn, NeedsAccount } from '@/lib/community';
import { tapHaptic, warnHaptic } from '@/lib/feel';
import { dayDate, plural } from '@/lib/format';
import {
  draftFromParty,
  draftProblems,
  getInvite,
  isAppleMusicLink,
  saveInvite,
  suggestCover,
  type CoverKind,
  type InviteDraft,
  type InviteStatus,
  type TitleStyle,
} from '@/lib/invites';
import { useStore } from '@/state/store';
import { useQuery } from '@/state/useQuery';

const COVERS: { id: CoverKind; label: string }[] = [
  { id: 'upload', label: 'Photo' },
  { id: 'bar', label: 'Your bar' },
  { id: 'color', label: 'Colors' },
  { id: 'emoji', label: 'Emoji' },
  { id: 'party', label: 'Party' },
  { id: 'classic', label: 'Classic' },
];
const EMOJI = ['🥂', '🍸', '🍾', '🎉', '🎂', '🏈', '🎄', '🍷', '🌮', '🎶', '🃏', '🔥'];
const STYLES = ['classic', 'modern', 'wide'] as const;
const STYLE_LABEL: Record<TitleStyle, string> = { classic: 'Classic', modern: 'Modern', wide: 'Wide' };
const ZONES = [
  { id: 'America/Chicago', label: 'Central' },
  { id: 'America/New_York', label: 'Eastern' },
  { id: 'America/Denver', label: 'Mountain' },
  { id: 'America/Los_Angeles', label: 'Pacific' },
];
const PAY: { app: PayApp; label: string; hint: string }[] = [
  { app: 'venmo', label: 'Venmo', hint: 'Your Venmo username' },
  { app: 'cashapp', label: 'Cash App', hint: 'Your $cashtag' },
  { app: 'zelle', label: 'Zelle', hint: 'The phone or email on your Zelle' },
];
const ACTIVITY_IDEAS = ['Spades', 'Dominoes', 'Karaoke', 'Cards', 'Movie', 'Dancing'];
const HOURS = Array.from({ length: 16 }, (_, i) => i + 8);
const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 || h === 24 ? 'AM' : 'PM'}`;
const DAY_MS = 86_400_000;

// The draft lives here while the host signs in or steps back from Preview, so nothing typed is lost.
const drafts = new Map<string, InviteDraft>();

/**
 * "Make the invite", in the same order as Apple Invites, in Drinkpicks' own look:
 * background, title and style, date, place, description, registry, extras, settings. Then Preview.
 * Leaving keeps a draft. Editing a sent invite tells guests what changed.
 */
export default function MakeInvite() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const party = useStore((s) => s.parties.find((p) => p.id === id));
  const profile = useStore((s) => s.profile);
  const mutate = useStore((s) => s.mutate);
  const data = useQuery(async (db) => ({ items: await repo.listItems(db, id), extras: await repo.listExtras(db, id) }), [id]);
  const items = useMemo(() => data?.items ?? [], [data]);
  const extras = useMemo(() => data?.extras ?? [], [data]);
  const [d, setD] = useState<InviteDraft | null>(() => drafts.get(id) ?? null);
  const [status, setStatus] = useState<InviteStatus | null>(null);
  const [saving, setSaving] = useState(false);
  const [activity, setActivity] = useState('');
  const [musicOn, setMusicOn] = useState<boolean | null>(null);
  const [more, setMore] = useState(false);

  // Start from the saved invite if there is one, else from the party.
  useEffect(() => {
    if (d || !party || !data) return;
    (async () => {
      const saved = (await isSignedIn()) ? await getInvite(party.id).catch(() => null) : null;
      setStatus(saved?.status ?? null);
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
  const end = d.endsAt ? new Date(d.endsAt) : null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Array.from({ length: 90 }, (_, n) => new Date(today.getTime() + n * DAY_MS));
  const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const sent = status === 'active' || status === 'canceled';
  const phoneZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const zones = ZONES.some((z) => z.id === phoneZone) ? ZONES : [...ZONES, { id: phoneZone, label: phoneZone.split('/').pop()!.replace(/_/g, ' ') }];

  function pickDay(day: Date) {
    const next = new Date(day);
    next.setHours(start.getHours(), start.getMinutes(), 0, 0);
    const shift = next.getTime() - start.getTime();
    set({ startsAt: next.toISOString(), endsAt: end ? new Date(end.getTime() + shift).toISOString() : null });
  }
  function pickHour(h: number) {
    const next = new Date(start);
    next.setHours(h, 0, 0, 0);
    // An end time before the new start moves with it.
    set({ startsAt: next.toISOString(), endsAt: end && end <= next ? new Date(next.getTime() + (end.getTime() - start.getTime())).toISOString() : d!.endsAt });
  }
  function pickEnd(hoursAfter: number | null) {
    set({ endsAt: hoursAfter === null ? null : new Date(start.getTime() + hoursAfter * 3600_000).toISOString() });
  }

  async function pickCover(kind: CoverKind) {
    tapHaptic();
    if (kind === 'upload') {
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, allowsEditing: true, aspect: [3, 4] });
      const uri = res.canceled ? null : res.assets[0]?.uri;
      if (uri) set({ cover: 'upload', coverUri: uri });
      return;
    }
    if (kind === 'color') return set({ cover: 'color', coverValue: d!.cover === 'color' && d!.coverValue ? d!.coverValue : suggestCover(party!).color });
    if (kind === 'emoji') return set({ cover: 'emoji', coverValue: d!.cover === 'emoji' && d!.coverValue ? d!.coverValue : suggestCover(party!).emoji });
    set({ cover: kind });
  }

  function picksIdea() {
    tapHaptic();
    const idea = suggestCover(party!);
    // Alternate between the color and the emoji idea, so a second tap shows the other one.
    if (d!.cover === 'color' && d!.coverValue === idea.color) set({ cover: 'emoji', coverValue: idea.emoji });
    else set({ cover: 'color', coverValue: idea.color });
    toast('Picks AI picked a background for this party.');
  }

  function addActivity(label: string) {
    const v = label.trim();
    if (!v || d!.activities.some((a) => a.toLowerCase() === v.toLowerCase()) || d!.activities.length >= 8) return;
    set({ activities: [...d!.activities, v.slice(0, 40)] });
    setActivity('');
  }

  function setPay(app: PayApp, handle: string) {
    const rest = d!.chipInLinks.filter((l) => l.app !== app);
    set({ chipInLinks: handle ? [...rest, { app, handle }] : rest });
  }

  /** The party follows the invite's day and time, so the party page, the widget and the countdown agree with it. */
  async function keepTime(startsAt: string) {
    if (Date.parse(startsAt) !== Date.parse(party!.dateTime)) await mutate((db) => repo.updateParty(db, party!.id, { dateTime: new Date(startsAt).toISOString() }));
  }

  /** Leaving: a new invite is kept as a draft on the server, so it shows under Drafts. */
  async function exit() {
    const back = () => (router.canGoBack() ? router.back() : router.replace({ pathname: '/party/[id]', params: { id: party!.id } }));
    if (status || !d!.title.trim() || !(await isSignedIn().catch(() => false))) return back();
    try {
      await saveInvite(party!, items, extras, d!, profile?.name ?? '', false);
      await keepTime(d!.startsAt);
      toast('Saved as a draft.');
    } catch {
      // Not saved on the server: the draft stays on this phone until the app closes.
    }
    back();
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
      // Before sending, Preview saves a draft. A sent invite saves its changes now.
      const saved = await saveInvite(party!, items, extras, d!, profile?.name ?? '', sent);
      setD(saved.draft);
      setStatus(saved.status);
      await keepTime(saved.draft.startsAt);
      if (sent) toast('Saved. Guests see the changes.');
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
  const need = items.filter((i) => i.source === 'needed').length;

  return (
    <Screen footer={<Button label={sent ? 'Save changes' : 'Preview'} onPress={next} loading={saving} />}>
      <BackLink label={sent ? 'Back' : 'Save draft'} onPress={exit} />
      <Text variant="title" accessibilityRole="header">
        {sent ? 'Edit the invite' : 'Make the invite'}
      </Text>
      {sent ? <Text variant="caption">Guests see changes right away. A new day, time or place sends them a note.</Text> : null}

      <InviteCover cover={d.cover} photoUri={coverPhoto} value={d.coverValue} title={d.title} startsAt={d.startsAt} place={[d.placeLabel, d.placeName].filter((s) => s.trim()).join(' · ')} height={300} />
      {d.cover === 'upload' && !d.coverUri && d.coverPath ? <Text variant="caption">Your photo is saved. Tap Photo to pick a different one.</Text> : null}

      {/* 1. Background */}
      <SectionTitle title="Background" right={<Button small kind="ghost" icon="sparkle" label="Picks AI idea" onPress={picksIdea} />} />
      <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel="Background">
        {COVERS.map((c) => (
          <Chip key={c.id} label={c.label} selected={d.cover === c.id} onPress={() => pickCover(c.id)} />
        ))}
      </View>
      {d.cover === 'color' ? (
        <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel="Color">
          {(Object.keys(COVER_COLORS) as CoverColor[]).map((c) => (
            <Press
              key={c}
              onPress={() => set({ coverValue: c })}
              accessibilityRole="radio"
              accessibilityState={{ selected: d.coverValue === c }}
              accessibilityLabel={c}
              style={[styles.swatch, { backgroundColor: COVER_COLORS[c][0] }, d.coverValue === c && styles.swatchOn]}
            >
              {null}
            </Press>
          ))}
        </View>
      ) : null}
      {d.cover === 'emoji' ? (
        <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel="Emoji">
          {EMOJI.map((e) => (
            <Press key={e} onPress={() => set({ coverValue: e })} accessibilityRole="radio" accessibilityState={{ selected: d.coverValue === e }} style={[styles.emoji, d.coverValue === e && styles.swatchOn]}>
              <Text style={{ fontSize: 24 }}>{e}</Text>
            </Press>
          ))}
        </View>
      ) : null}

      {/* 2. Title and style */}
      <Field label="Invite name" value={d.title} onChangeText={(title) => set({ title })} maxLength={80} />
      <Segmented options={STYLES} value={d.titleStyle} onChange={(titleStyle) => set({ titleStyle })} labels={STYLE_LABEL} />

      {/* 3. Date */}
      <SectionTitle title="Day" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {days.map((day) => (
          <Chip key={day.toDateString()} label={sameDay(day, today) ? 'Today' : dayDate(day)} selected={sameDay(day, start)} onPress={() => pickDay(day)} />
        ))}
      </ScrollView>
      <Group>
        <ToggleRow label="All day" value={d.allDay} onChange={(allDay) => set({ allDay, endsAt: allDay ? null : d.endsAt })} last />
      </Group>
      {!d.allDay ? (
        <>
          <SectionTitle title="Starts" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {HOURS.map((h) => (
              <Chip key={h} label={hourLabel(h)} selected={start.getHours() === h} onPress={() => pickHour(h)} />
            ))}
          </ScrollView>
          <SectionTitle title="Ends" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            <Chip label="No end time" selected={!end} onPress={() => pickEnd(null)} />
            {[2, 3, 4, 5, 6].map((n) => {
              const at = new Date(start.getTime() + n * 3600_000);
              return <Chip key={n} label={hourLabel(at.getHours())} selected={!!end && end.getTime() === at.getTime()} onPress={() => pickEnd(n)} accessibilityLabel={`Ends at ${hourLabel(at.getHours())}`} />;
            })}
          </ScrollView>
        </>
      ) : null}
      <SectionTitle title="Time zone" />
      <View style={styles.wrap}>
        {zones.map((z) => (
          <Chip key={z.id} label={z.label} selected={d.timeZone === z.id} onPress={() => set({ timeZone: z.id })} />
        ))}
      </View>

      {/* 4. Location */}
      <Field label="Place name" placeholder="Glen's rooftop" value={d.placeLabel} onChangeText={(placeLabel) => set({ placeLabel })} maxLength={80} hint="Optional. What you call the spot." />
      <Field label="Area" placeholder="Dallas" value={d.placeName} onChangeText={(placeName) => set({ placeName })} maxLength={80} hint="Everyone with the link sees this, with the weather." />
      <Field
        label="Address"
        placeholder="Street, apartment, gate code"
        value={d.address}
        onChangeText={(address) => set({ address })}
        maxLength={200}
        textContentType="fullStreetAddress"
        hint="Guests see it, with a map, after they say Going or Maybe."
      />

      {/* 5. Description */}
      <Field label="Description" placeholder="Spades, dominoes and good drinks." value={d.description} onChangeText={(description) => set({ description })} maxLength={600} multiline style={styles.multi} />
      <Text variant="caption">{`From ${profile?.name?.trim() || 'you'}. Change your name in Settings.`}</Text>

      {/* 6. Registry */}
      <SectionTitle title="Drink registry" />
      <Group>
        <ToggleRow
          label="Drinks to bring"
          hint={items.length ? `${plural(items.length, 'drink')} from your party${need ? `, ${need} still needed` : ''}. Guests claim one, buy it at the store and bring it.` : 'Add drinks to the party first.'}
          value={d.registryOn && items.length > 0}
          onChange={(registryOn) => items.length && set({ registryOn })}
          last
        />
      </Group>

      {/* 7. Extras */}
      <SectionTitle title="Add to your invite" />
      <Group>
        <ToggleRow label="Chip in" hint="For extras like food, ice and cups. Never drinks." value={d.chipIn} onChange={(chipIn) => set({ chipIn })} />
        <ToggleRow label="Shared album" hint="Opens on the day of the party." value={d.albumOn} onChange={(albumOn) => set({ albumOn })} />
        <ToggleRow label="Apple Music playlist" hint="Paste a playlist link." value={music} onChange={(on) => { setMusicOn(on); if (!on) set({ playlistUrl: '', playlistTitle: '', playlistCollab: false }); }} />
        <ToggleRow label="Vote on activities" hint="Spades, dominoes, karaoke." value={d.activities.length > 0 || activity !== ''} onChange={(on) => (on ? addActivity(ACTIVITY_IDEAS[0]) : set({ activities: [] }))} />
        <ToggleRow label="Poll" hint="Ask guests one question." value={!!poll} onChange={(on) => set({ poll: on ? { question: '', options: ['', ''], multiple: false, closesAt: null, hostOnly: false } : null })} />
        <ToggleRow label="Links" hint="Dress code, parking." value={d.links.length > 0} onChange={(on) => set({ links: on ? [{ label: '', url: '' }] : [] })} last />
      </Group>

      {d.chipIn ? (
        <View style={styles.block}>
          <Text variant="label">Where guests can chip in</Text>
          {PAY.map((p) => (
            <Field
              key={p.app}
              label={p.label}
              placeholder={p.hint}
              value={d.chipInLinks.find((l) => l.app === p.app)?.handle ?? ''}
              onChangeText={(h) => setPay(p.app, h)}
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={80}
            />
          ))}
          <Text variant="caption">Only for extras. Guests buy drinks themselves at the store.</Text>
        </View>
      ) : null}

      {d.albumOn ? (
        <View style={styles.block}>
          <Text variant="label">Who can see and add photos</Text>
          <Segmented options={['going', 'chosen'] as const} value={d.albumAccess} onChange={(albumAccess) => set({ albumAccess })} labels={{ going: 'Everyone going', chosen: 'People I choose' }} />
          {d.albumAccess === 'chosen' ? <Text variant="caption">Guests can ask. You approve them on Who&apos;s coming.</Text> : null}
        </View>
      ) : null}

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
          <Group>
            <ToggleRow label="Guests can add songs" hint="Make it a collaborative playlist in Apple Music too." value={d.playlistCollab} onChange={(playlistCollab) => set({ playlistCollab })} last />
          </Group>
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
          {poll.options.length < 6 ? <Button small kind="ghost" icon="plus" label="Add an answer" onPress={() => set({ poll: { ...poll, options: [...poll.options, ''] } })} /> : null}
          <Group>
            <ToggleRow label="Guests can pick more than one" value={poll.multiple} onChange={(multiple) => set({ poll: { ...poll, multiple } })} />
            <ToggleRow label="Only I see the results" value={poll.hostOnly} onChange={(hostOnly) => set({ poll: { ...poll, hostOnly } })} last />
          </Group>
          <Text variant="label">Voting closes</Text>
          <View style={styles.wrap}>
            {[
              { label: 'Never', at: null },
              { label: 'Day before', at: new Date(start.getTime() - DAY_MS).toISOString() },
              { label: 'When it starts', at: start.toISOString() },
            ].map((c) => (
              <Chip key={c.label} label={c.label} selected={poll.closesAt === c.at || (!poll.closesAt && !c.at)} onPress={() => set({ poll: { ...poll, closesAt: c.at } })} />
            ))}
          </View>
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

      {/* 8. Guests and settings */}
      <SectionTitle title="Guests" />
      <Stepper label="Extra guests each" value={d.extraGuests} onChange={(extraGuests) => set({ extraGuests })} min={0} max={10} />
      <Group>
        <ToggleRow label="Ask how many kids" value={d.askKids} onChange={(askKids) => set({ askKids })} />
        <ToggleRow label="Approve guests" hint="New answers wait for you. They see the address after you say yes." value={d.approveGuests} onChange={(approveGuests) => set({ approveGuests })} />
        <ToggleRow label="Show guest list" hint="Guests who answered see who's coming." value={d.showGuestList} onChange={(showGuestList) => set({ showGuestList })} last />
      </Group>

      <Press onPress={() => setMore(!more)} accessibilityRole="button" accessibilityState={{ expanded: more }} style={styles.moreRow}>
        <Text variant="label" style={{ color: colors.brass }}>{more ? 'Fewer settings' : 'More settings'}</Text>
      </Press>
      {more ? (
        <>
          <Group>
            <ToggleRow label="Show who's invited before they answer" value={d.showInvitedFirst} onChange={(showInvitedFirst) => set({ showInvitedFirst })} />
            <ToggleRow label="Pause replies" hint="Guests can look but not answer." value={d.repliesPaused} onChange={(repliesPaused) => set({ repliesPaused })} />
            <ToggleRow label="Hide the cover on the shared link" hint="Only personal links show it." value={d.hideCover} onChange={(hideCover) => set({ hideCover })} />
            <ToggleRow label="Confirm guest email" hint="The shared link asks for an email and a 6-digit code first. Personal links skip it." value={d.confirmEmail} onChange={(confirmEmail) => set({ confirmEmail })} last />
          </Group>
          <Field label="Cover description" placeholder="A rooftop at sunset with string lights" value={d.coverAlt} onChangeText={(coverAlt) => set({ coverAlt })} maxLength={200} hint="Read out by VoiceOver for guests who can't see the cover." />
          <Field label="Link preview title" placeholder={d.title} value={d.linkTitle} onChangeText={(linkTitle) => set({ linkTitle })} maxLength={80} hint="What the card in Messages says." />
          <Field label="Link preview text" placeholder="Tap to answer and see what to bring." value={d.linkDescription} onChangeText={(linkDescription) => set({ linkDescription })} maxLength={200} />
        </>
      ) : null}

      <Text variant="caption" style={{ color: colors.dust }}>
        Guests answer in their browser. They get the free app to claim a bottle.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chips: { gap: 8, paddingRight: 20 },
  multi: { minHeight: 88, textAlignVertical: 'top' },
  block: { gap: 10 },
  swatch: { width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: 'transparent' },
  swatchOn: { borderColor: colors.brass },
  emoji: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.raised, borderWidth: 2, borderColor: 'transparent' },
  moreRow: { minHeight: 44, justifyContent: 'center' },
});
