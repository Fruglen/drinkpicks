import { ClipboardPasteButton, type PasteEventPayload } from 'expo-clipboard';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, useWindowDimensions, View, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { sceneImages } from '@/data/images';
import * as repo from '@/data/repos';
import { Button } from '@/design/components/Button';
import { Field } from '@/design/components/Field';
import { Icon, IconName } from '@/design/components/Icon';
import { Press } from '@/design/components/Press';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { AGE_BLOCK_KEY, blockedUntil, checkAge, MIN_AGE } from '@/lib/age';
import { successHaptic, warnHaptic } from '@/lib/feel';
import { adoptGuest, parseInviteLink, type InviteLink } from '@/lib/inviteGuest';
import { parsePartyLink } from '@/lib/links';
import { useStore } from '@/state/store';

type Step = 'hello' | 'age' | 'under' | 'name' | 'start';
type Start = 'empty' | 'scan';

export default function Welcome() {
  const insets = useSafeAreaInsets();
  const { height: screenH } = useWindowDimensions();
  // 330pt on tall phones, smaller on a 4.7" iPhone SE so the features show above the buttons.
  const heroH = Math.min(330, Math.round(screenH * 0.36));
  const { profile, mutate } = useStore();
  const [step, setStep] = useState<Step>(profile?.ageConfirmedAt ? 'name' : 'hello');
  const [name, setName] = useState(profile?.name ?? '');
  const [start, setStart] = useState<Start>('empty');
  const [busy, setBusy] = useState(false);
  const [then, setThen] = useState<'setup' | 'sign-in'>('setup');
  const [month, setMonth] = useState('');
  const [day, setDay] = useState('');
  const [year, setYear] = useState('');
  // Typing a full month moves on to the day, and a full day to the year.
  const dayRef = useRef<TextInputInstance>(null);
  const yearRef = useRef<TextInputInstance>(null);
  const [ageNote, setAgeNote] = useState<string | null>(null);
  const db = useStore((s) => s.db);
  // An invite link that opened the app before setup. It opens right after the last step.
  const [invite, setInvite] = useState<InviteLink | null>(null);
  // A shared party link (drink list and votes), kept the same way.
  const [partyToken, setPartyToken] = useState<string | null>(null);
  const opened = !!invite || !!partyToken;

  useEffect(() => {
    const take = (url: string | null | undefined) => {
      const found = url ? parseInviteLink(url) : null;
      if (found) setInvite(found);
      const party = url && !found ? parsePartyLink(url) : null;
      if (party) setPartyToken(party);
    };
    Linking.getInitialURL().then(take).catch(() => {});
    const sub = Linking.addEventListener('url', (e) => take(e.url));
    return () => sub.remove();
  }, []);

  // A fresh install can't see the link it came from. The web page put it on the clipboard, and
  // iOS's own Paste button reads it only when the guest taps it (no paste prompt pops up by itself).
  const onPaste = (data: PasteEventPayload) => {
    const found = data.type === 'text' ? parseInviteLink(data.text) : null;
    const party = data.type === 'text' && !found ? parsePartyLink(data.text) : null;
    if (!found && !party) {
      warnHaptic();
      toast('That is not an invite or party link. Tap the link in your messages again.', 'warn');
      return;
    }
    successHaptic();
    if (found) setInvite(found);
    else setPartyToken(party);
  };

  // Someone who said they are under 21 sees the "sorry" screen for a day.
  useEffect(() => {
    if (!db || profile?.ageConfirmedAt) return;
    repo.kvGet(db, AGE_BLOCK_KEY).then((v) => {
      if (v && Date.parse(v) > Date.now()) setStep('under');
    });
  }, [db, profile?.ageConfirmedAt]);

  const startAge = (next: 'setup' | 'sign-in') => {
    setThen(next);
    setStep('age');
  };

  const confirmAge = async () => {
    const r = checkAge(year, month, day);
    if (r === 'invalid') {
      warnHaptic();
      setAgeNote('Check the date. Use numbers, like 7, 14, 1990.');
      return;
    }
    if (r === 'under') {
      await mutate((db) => repo.kvSet(db, AGE_BLOCK_KEY, blockedUntil()));
      setStep('under');
      return;
    }
    // Only the confirmation time is saved, never the birth date.
    await mutate((db) => repo.updateProfile(db, { ageConfirmedAt: new Date().toISOString() }));
    if (then === 'sign-in') router.push('/sign-in');
    else setStep('name');
  };

  const finish = async () => {
    setBusy(true);
    await mutate(async (db) => {
      await repo.updateProfile(db, { name: name.trim(), onboarded: true });
    });
    successHaptic();
    if (invite) {
      await adoptGuest(invite.token, invite);
      router.replace({ pathname: '/invite/[token]', params: { token: invite.token, welcome: '1', ...(invite.claim ? { claim: invite.claim } : {}) } });
      return;
    }
    if (partyToken) {
      router.replace({ pathname: '/p/[token]', params: { token: partyToken } });
      return;
    }
    router.replace(start === 'scan' ? { pathname: '/add-bottle', params: { scan: 'photo' } } : '/bar');
  };

  if (step === 'hello') {
    return (
      <View style={styles.root}>
        <Screen
          bleedTop
          footer={
            <>
              <Button label="Get started" onPress={() => startAge('setup')} accessibilityHint="Asks for your date of birth" />
              <Button
                label="I already have an account"
                kind="ghost"
                onPress={() => startAge('sign-in')}
                style={{ minHeight: 44 }}
                accessibilityHint="Asks for your date of birth, then opens sign-in"
              />
              <Text variant="captionSm" style={{ textAlign: 'center' }}>Drinkpicks does not sell drinks or alcohol. Please drink responsibly.</Text>
            </>
          }>
          <View style={[styles.hero, { height: heroH + insets.top }]}>
            <Image source={sceneImages.barCabinet} contentFit="cover" contentPosition={{ left: '50%', top: '30%' }} style={StyleSheet.absoluteFill} accessible accessibilityLabel="A warmly lit home bar cabinet full of bottles" />
            <LinearGradient colors={['rgba(20,13,15,0)', colors.ink]} locations={[0.45, 1]} style={StyleSheet.absoluteFill} />
          </View>
          <View style={styles.titleBlock}>
            <Text variant="hero" style={{ textAlign: 'center' }} accessibilityRole="header">Drinkpicks</Text>
            <Text variant="body" style={{ fontSize: 18, lineHeight: 24, color: colors.heroSub, textAlign: 'center' }}>Your home bar, tracked. Parties, planned.</Text>
          </View>
          <View style={{ gap: 16, paddingHorizontal: 4, paddingTop: 8 }}>
            <Feature icon="camera" title="Snap your bottles" body="Take a photo of a bottle to add it and track how full it is." />
            <Feature icon="bag" title="Stay stocked" body="Get a heads-up before a bottle runs out. Keep a list to take to any store." />
            <Feature icon="glass" title="Plan parties together" body="Picks builds the drink list. Friends say which bottle they will bring." />
          </View>
          {opened ? (
            <View style={styles.invite} accessible accessibilityLabel={`You opened ${invite ? 'an invite' : 'a party'}. Tap Get started. After two quick steps it opens.`}>
              <Icon name="gift" size={22} color={colors.brass} />
              <Text variant="bodySm" style={{ flex: 1 }}>You opened {invite ? 'an invite' : 'a party'}. Tap Get started. After two quick steps it opens.</Text>
            </View>
          ) : (
            <View style={styles.invite}>
              <Text variant="bodySm" style={{ flex: 1, color: colors.mist }}>Opened an invite or a party? Paste the link, or tap it again in your messages.</Text>
              <ClipboardPasteButton onPress={onPaste} acceptedContentTypes={['plain-text', 'url']} displayMode="iconAndLabel" cornerStyle="capsule" style={styles.paste} />
            </View>
          )}
        </Screen>
      </View>
    );
  }

  if (step === 'age') {
    return (
      <Screen footer={<Button label="Continue" onPress={confirmAge} disabled={!month || !day || year.length !== 4} />}>
        <BackLink label="Back" onPress={() => setStep('hello')} />
        <Text variant="title" accessibilityRole="header">When were you born?</Text>
        <Text variant="secondary">Drinkpicks is for adults {MIN_AGE} and older. We only save that you confirmed, not your birth date.</Text>
        <View style={styles.dateRow}>
          <View style={{ flex: 1 }}>
            <Field label="Month" value={month} onChangeText={(t) => { const v = t.replace(/\D/g, ''); setMonth(v); setAgeNote(null); if (v.length === 2 || Number(v) > 1) dayRef.current?.focus(); }} placeholder="MM" keyboardType="number-pad" maxLength={2} autoFocus accessibilityLabel="Birth month, number" />
          </View>
          <View style={{ flex: 1 }}>
            <Field inputRef={dayRef as never} label="Day" value={day} onChangeText={(t) => { const v = t.replace(/\D/g, ''); setDay(v); setAgeNote(null); if (v.length === 2 || Number(v) > 3) yearRef.current?.focus(); }} placeholder="DD" keyboardType="number-pad" maxLength={2} accessibilityLabel="Birth day" />
          </View>
          <View style={{ flex: 1.4 }}>
            <Field inputRef={yearRef as never} label="Year" value={year} onChangeText={(t) => { setYear(t.replace(/\D/g, '')); setAgeNote(null); }} placeholder="YYYY" keyboardType="number-pad" maxLength={4} accessibilityLabel="Birth year, four digits" />
          </View>
        </View>
        {ageNote ? <Text variant="bodySm" style={{ color: colors.champagne }} accessibilityLiveRegion="polite">{ageNote}</Text> : null}
        <Text variant="caption">Please drink responsibly.</Text>
      </Screen>
    );
  }

  if (step === 'under') {
    return (
      <Screen>
        <View style={styles.under}>
          <Icon name="lock" size={40} color={colors.brass} />
          <Text variant="title" accessibilityRole="header" style={{ textAlign: 'center' }}>Sorry, not yet</Text>
          <Text variant="secondary" style={{ textAlign: 'center' }}>Drinkpicks is only for adults {MIN_AGE} and older.</Text>
        </View>
      </Screen>
    );
  }

  if (step === 'name') {
    return (
      <Screen
        footer={<Button label={invite ? 'Open the invite' : partyToken ? 'Open the party' : 'Next'} onPress={() => (opened ? finish() : setStep('start'))} loading={busy} disabled={!name.trim()} />}>
        <StepDots at={1} />
        <Text variant="title" accessibilityRole="header">What should we call you?</Text>
        <Text variant="secondary">Your name shows on My Bar and on party lists you share.</Text>
        <Field
          label="Your first name"
          value={name}
          onChangeText={setName}
          placeholder="Alex"
          autoFocus
          autoCapitalize="words"
          textContentType="givenName"
          returnKeyType="next"
          onSubmitEditing={() => name.trim() && (opened ? finish() : setStep('start'))}
        />
      </Screen>
    );
  }

  return (
    <Screen footer={<Button label={start === 'scan' ? 'Open the camera' : 'Done'} onPress={finish} loading={busy} />}>
      <BackLink label="Back" onPress={() => setStep('name')} />
      <StepDots at={2} />
      <Text variant="title" accessibilityRole="header">How do you want to start?</Text>
      <View style={{ gap: 10 }} accessibilityRole="radiogroup">
        <Choice on={start === 'empty'} onPress={() => setStart('empty')} icon="bottle" title="Start empty" body="Add bottles one at a time." />
        <Choice on={start === 'scan'} onPress={() => setStart('scan')} icon="camera" title="Snap my first bottle" body="Opens the camera. Take a photo of the label." />
      </View>
    </Screen>
  );
}

function Feature({ icon, title, body }: { icon: IconName; title: string; body: string }) {
  return (
    <View style={styles.feature} accessible accessibilityLabel={`${title}. ${body}`}>
      <View style={styles.featureIcon}>
        <Icon name={icon} size={22} color={colors.brass} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="h3">{title}</Text>
        <Text variant="bodySm" style={{ fontSize: 14, color: colors.mist }}>{body}</Text>
      </View>
    </View>
  );
}

function Choice({ on, onPress, icon, title, body }: { on: boolean; onPress: () => void; icon: IconName; title: string; body: string }) {
  return (
    <Press onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${title}. ${body}`} style={[styles.choice, on && styles.choiceOn]}>
      <View style={styles.featureIcon}>
        <Icon name={icon} size={22} color={colors.brass} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="h3">{title}</Text>
        <Text variant="caption" style={{ color: colors.mist, fontSize: 14, lineHeight: 19 }}>{body}</Text>
      </View>
      <View style={[styles.radio, on && styles.radioOn]}>{on ? <Icon name="check" size={14} color={colors.selectedChipText} strokeWidth={3} /> : null}</View>
    </Press>
  );
}

function StepDots({ at }: { at: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6 }} accessible accessibilityLabel={`Step ${at} of 2`}>
      {[1, 2].map((n) => (
        <View key={n} style={{ width: 28, height: 4, borderRadius: 2, backgroundColor: n <= at ? colors.brass : colors.line }} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ink },
  hero: { marginHorizontal: -20, overflow: 'hidden' },
  invite: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.raised },
  paste: { width: 110, height: 44 },
  titleBlock: { gap: 8, marginTop: -56 },
  feature: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  featureIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.iconTile, borderWidth: 1, borderColor: colors.oxbloodDark, alignItems: 'center', justifyContent: 'center' },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.raised },
  choiceOn: { borderColor: colors.brass },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  dateRow: { flexDirection: 'row', gap: 10 },
  under: { alignItems: 'center', gap: 14, paddingTop: 120 },
  radioOn: { backgroundColor: colors.brass, borderColor: colors.brass },
});
