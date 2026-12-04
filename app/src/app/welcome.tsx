import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { sceneImages } from '@/data/images';
import * as repo from '@/data/repos';
import { loadSampleData } from '@/data/seed';
import { Button } from '@/design/components/Button';
import { Field } from '@/design/components/Field';
import { Icon, IconName } from '@/design/components/Icon';
import { Press } from '@/design/components/Press';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { colors } from '@/design/tokens';
import { successHaptic } from '@/lib/feel';
import { useStore } from '@/state/store';

type Step = 'hello' | 'name' | 'start';
type Start = 'empty' | 'sample' | 'snap';

export default function Welcome() {
  const insets = useSafeAreaInsets();
  const { profile, mutate } = useStore();
  const [step, setStep] = useState<Step>(profile?.ageConfirmedAt ? 'name' : 'hello');
  const [name, setName] = useState(profile?.name ?? '');
  const [start, setStart] = useState<Start>('empty');
  const [busy, setBusy] = useState(false);

  const confirm21 = async () => {
    await mutate((db) => repo.updateProfile(db, { ageConfirmedAt: new Date().toISOString() }));
    setStep('name');
  };

  const finish = async () => {
    setBusy(true);
    await mutate(async (db) => {
      if (start === 'sample') await loadSampleData(db);
      await repo.updateProfile(db, { name: name.trim(), onboarded: true });
    });
    successHaptic();
    router.replace(start === 'snap' ? '/scan' : '/bar');
  };

  if (step === 'hello') {
    return (
      <View style={styles.root}>
        <Screen
          bleedTop
          footer={
            <>
              <Button label="I'm 21 or older. Let's go" onPress={confirm21} accessibilityHint="Confirms you are 21 or older" />
              <Button
                label="I already have an account"
                kind="ghost"
                onPress={async () => {
                  await confirm21();
                  router.push('/sign-in');
                }}
                style={{ minHeight: 44 }}
                accessibilityHint="Confirms you are 21 or older, then opens sign-in"
              />
              <Text variant="captionSm" style={{ textAlign: 'center' }}>Please drink responsibly.</Text>
            </>
          }>
          <View style={[styles.hero, { height: 330 + insets.top }]}>
            <Image source={sceneImages.shelfHero} contentFit="cover" contentPosition={{ left: '45%', top: '25%' }} style={StyleSheet.absoluteFill} accessible accessibilityLabel="A home bar with lit walnut shelves full of bottles" />
            <LinearGradient colors={['rgba(20,13,15,0)', colors.ink]} locations={[0.45, 1]} style={StyleSheet.absoluteFill} />
          </View>
          <View style={styles.titleBlock}>
            <Text variant="hero" style={{ textAlign: 'center' }} accessibilityRole="header">Drinkpicks</Text>
            <Text variant="body" style={{ fontSize: 18, lineHeight: 24, color: colors.heroSub, textAlign: 'center' }}>The AI bar that keeps track for you.</Text>
          </View>
          <View style={{ gap: 16, paddingHorizontal: 4, paddingTop: 8 }}>
            <Feature icon="sparkles" title="Snap your shelf" body="AI adds every bottle and how full it is." />
            <Feature icon="truck" title="Never run dry" body="AI warns you early. Restock in one tap." />
            <Feature icon="glass" title="Plan parties together" body="AI builds the list. Friends bring or gift drinks." />
          </View>
        </Screen>
      </View>
    );
  }

  if (step === 'name') {
    return (
      <Screen
        footer={<Button label="Next" onPress={() => setStep('start')} disabled={!name.trim()} />}>
        <StepDots at={1} />
        <Text variant="title" accessibilityRole="header">What should we call you?</Text>
        <Text variant="secondary">Your name shows on My Bar and on party lists you share.</Text>
        <Field
          label="Your first name"
          value={name}
          onChangeText={setName}
          placeholder="Glen"
          autoFocus
          autoCapitalize="words"
          textContentType="givenName"
          returnKeyType="next"
          onSubmitEditing={() => name.trim() && setStep('start')}
        />
      </Screen>
    );
  }

  return (
    <Screen footer={<Button label={start === 'snap' ? 'Open the camera' : 'Done'} onPress={finish} loading={busy} />}>
      <BackLink label="Back" onPress={() => setStep('name')} />
      <StepDots at={2} />
      <Text variant="title" accessibilityRole="header">How do you want to start?</Text>
      <View style={{ gap: 10 }} accessibilityRole="radiogroup">
        <Choice on={start === 'empty'} onPress={() => setStart('empty')} icon="bottle" title="Start empty" body="Add bottles one at a time." />
        <Choice on={start === 'sample'} onPress={() => setStart('sample')} icon="glass" title="Load sample bar" body="8 bottles, friends and parties to look around. Clear it any time in Settings." />
        <Choice on={start === 'snap'} onPress={() => setStart('snap')} icon="sparkles" title="Snap my shelf" body="Picks AI reads your bottles from one photo." />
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
  titleBlock: { gap: 8, marginTop: -56 },
  feature: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  featureIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.iconTile, borderWidth: 1, borderColor: colors.oxbloodDark, alignItems: 'center', justifyContent: 'center' },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.raised },
  choiceOn: { borderColor: colors.brass },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  radioOn: { backgroundColor: colors.brass, borderColor: colors.brass },
});
