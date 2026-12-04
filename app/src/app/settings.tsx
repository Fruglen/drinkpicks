import Constants from 'expo-constants';
import { File, Paths } from 'expo-file-system';
import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useEffect, useState } from 'react';
import { Alert, Linking, StyleSheet, View } from 'react-native';
import * as repo from '@/data/repos';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Chip } from '@/design/components/Chip';
import { Field } from '@/design/components/Field';
import { Icon } from '@/design/components/Icon';
import { Group, InfoRow, SectionTitle } from '@/design/components/Rows';
import { BackLink, Screen } from '@/design/components/Screen';
import { Sheet } from '@/design/components/Sheet';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { ToggleRow } from '@/design/components/Toggle';
import { colors } from '@/design/tokens';
import { hhmmLabel, NOTIFY_DAY_NAMES, shortDate } from '@/lib/format';
import { askReminderPermission } from '@/lib/notifications';
import { deleteMyAccount, isSupabaseOn, signOut, useSession } from '@/lib/supabase';
import { useStore } from '@/state/store';
import { isAnalyticsOn, setAnalyticsOn } from '@/lib/analytics';
import { isDemoAI } from '@/lib/ai-client';
import { PURCHASES_ON } from '@/lib/flags';

const TIMES = ['09:00', '12:00', '17:00', '18:00', '19:00', '20:00'] as const;
const DAYS = [1, 2, 3, 4, 5, 6, 7] as const;

type Info = 'photos' | 'privacy' | null;

export default function Settings() {
  const { profile, bar, mutate, loadSamples } = useStore();
  const session = useSession();
  const [name, setName] = useState(profile?.name ?? '');
  const [info, setInfo] = useState<Info>(null);
  const [busy, setBusy] = useState(false);
  const [stats, setStats] = useState(true);
  useEffect(() => {
    isAnalyticsOn().then(setStats);
  }, []);
  const toggleStats = (on: boolean) => {
    setStats(on);
    setAnalyticsOn(on).then(() => toast(on ? 'Thanks. Usage stats are on.' : 'Usage stats are off. Nothing more is sent.'));
  };
  if (!profile) return <Screen>{null}</Screen>;
  const hasSamples = bar.some((b) => b.isSample);

  const saveName = () => {
    const n = name.trim();
    if (n && n !== profile.name) mutate((db) => repo.updateProfile(db, { name: n })).then(() => toast('Name saved'));
  };

  async function setReminder(on: boolean) {
    if (on) {
      const ok = await askReminderPermission();
      if (!ok) {
        Alert.alert('Notifications are off', 'Turn on notifications for Drinkpicks in the iPhone Settings app to get the weekend reminder.', [
          { text: 'Not now', style: 'cancel' },
          { text: 'Open Settings', onPress: () => Linking.openSettings() },
        ]);
        return;
      }
    }
    await mutate((db) => repo.updateProfile(db, { weekendCheckOn: on }));
    toast(on ? `Reminder on: ${NOTIFY_DAY_NAMES[profile!.weekendCheckDay]} at ${hhmmLabel(profile!.weekendCheckTime)}` : 'Reminder off');
  }

  async function exportData() {
    setBusy(true);
    try {
      const data = await mutate((db) => repo.exportAll(db));
      const file = new File(Paths.cache, `drinkpicks-export-${new Date().toISOString().slice(0, 10)}.json`);
      if (file.exists) file.delete();
      file.create();
      await file.write(JSON.stringify(data, null, 2));
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Export my Drinkpicks data' });
      else toast('Saved the export file.');
    } catch {
      toast('Could not export. Try again.', 'warn');
    } finally {
      setBusy(false);
    }
  }

  function deleteData() {
    Alert.alert('Delete all my data?', 'Your bar, parties, friends, lists and settings are erased from this phone. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete everything',
        style: 'destructive',
        onPress: async () => {
          await mutate((db) => repo.deleteAll(db));
          toast('All data deleted');
        },
      },
    ]);
  }

  function deleteAccount() {
    Alert.alert(
      'Delete my account?',
      'Your Drinkpicks account and everything saved with it on our server are deleted. Your data on this phone is erased too. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete account',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            try {
              await deleteMyAccount();
              await mutate((db) => repo.deleteAll(db));
              toast('Account deleted');
            } catch {
              toast('Could not delete the account. Check your connection and try again.', 'warn');
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );
  }

  async function doSignOut() {
    await signOut();
    toast('Signed out. Your bar stays on this phone.');
  }

  return (
    <Screen>
      <BackLink label="My Bar" />
      <Text variant="title" accessibilityRole="header">
        Settings
      </Text>

      <SectionTitle title="You" />
      <Field label="Name" value={name} onChangeText={setName} onBlur={saveName} onSubmitEditing={saveName} returnKeyType="done" accessibilityLabel="Your name" />
      <Group>
        <InfoRow label="21 or older" value={profile.ageConfirmedAt ? `Confirmed ${shortDate(profile.ageConfirmedAt)}` : 'Not confirmed'} last />
      </Group>

      <SectionTitle title="Account" />
      {isSupabaseOn() ? (
        session ? (
          <>
            <Group>
              <InfoRow label="Signed in as" value={session.user.email ?? 'Email account'} last />
            </Group>
            <Button kind="secondary" label="Sign out" onPress={doSignOut} />
            <Button kind="ghost" small icon="trash" label="Delete my account" onPress={deleteAccount} disabled={busy} />
          </>
        ) : (
          <>
            <Text variant="secondary">Sign in to keep your bar safe and share it with friends.</Text>
            <Button kind="secondary" label="Sign in or make an account" onPress={() => router.push('/sign-in')} />
          </>
        )
      ) : (
        <Text variant="secondary">Accounts are coming. Your bar is saved on this phone.</Text>
      )}

      <SectionTitle title="Weekend bar check" />
      <Group>
        <ToggleRow label="Remind me" value={profile.weekendCheckOn} onChange={setReminder} hint="Skipped when you updated your bar in the last 3 days." last />
      </Group>
      {profile.weekendCheckOn ? (
        <>
          <View style={styles.wrap}>
            {DAYS.map((d) => (
              <Chip
                key={d}
                label={NOTIFY_DAY_NAMES[d].slice(0, 3)}
                accessibilityLabel={NOTIFY_DAY_NAMES[d]}
                selected={profile.weekendCheckDay === d}
                onPress={() => mutate((db) => repo.updateProfile(db, { weekendCheckDay: d }))}
              />
            ))}
          </View>
          <View style={styles.wrap}>
            {TIMES.map((t) => (
              <Chip key={t} label={hhmmLabel(t)} selected={profile.weekendCheckTime === t} onPress={() => mutate((db) => repo.updateProfile(db, { weekendCheckTime: t }))} />
            ))}
          </View>
        </>
      ) : null}

      <SectionTitle title="Sound and touch" />
      <Group>
        <ToggleRow label="Sounds" value={profile.soundOn} onChange={(v) => mutate((db) => repo.updateProfile(db, { soundOn: v }))} />
        <ToggleRow label="Haptics" value={profile.hapticsOn} onChange={(v) => mutate((db) => repo.updateProfile(db, { hapticsOn: v }))} last />
      </Group>

      <SectionTitle title="Sample bar" />
      <Group>
        <InfoRow label="Load sample bar" value="8 bottles, friends, parties" onPress={() => loadSamples().then(() => toast('Sample bar loaded'))} last={!hasSamples} />
        {hasSamples ? <InfoRow label="Remove sample data" valueColor={colors.wineRose} onPress={() => mutate((db) => repo.clearSamples(db)).then(() => toast('Sample data removed'))} last /> : null}
      </Group>

      {PURCHASES_ON ? (
        <>
          <SectionTitle title="Drinkpicks Pro" />
          <Group>
            <InfoRow label="See Pro and Party Pass" onPress={() => router.push('/paywall')} last />
          </Group>
        </>
      ) : null}

      <SectionTitle title="Your data" />
      <Group>
        {isDemoAI() ? null : <InfoRow label="How Picks AI uses your photos" onPress={() => setInfo('photos')} />}
        <InfoRow label="Privacy" onPress={() => setInfo('privacy')} />
        <ToggleRow label="Share usage stats" value={stats} onChange={toggleStats} hint="Which screens and features get used, with no name, email or drink names. Helps us plan updates." />
        <InfoRow label={busy ? 'Exporting…' : 'Export my data (JSON)'} onPress={busy ? undefined : exportData} />
        <InfoRow label="Delete all my data" valueColor={colors.wineRose} onPress={deleteData} last />
      </Group>

      <Card tinted>
        <View style={styles.ride}>
          <Icon name="car" size={22} color={colors.brass} />
          <View style={{ flex: 1 }}>
            <Text variant="h3">Please drink responsibly</Text>
            <Text variant="secondary">Plan your ride home before the party starts. Use a rideshare, a sober friend or a taxi.</Text>
          </View>
        </View>
      </Card>
      <Text variant="caption" style={styles.center}>
        Drinkpicks {Constants.expoConfig?.version ?? ''} · For adults 21 and older
      </Text>

      <Sheet visible={info === 'photos'} onClose={() => setInfo(null)} title="How Picks AI uses your photos">
        <View style={styles.sheet}>
          <Text variant="body">When you snap your shelf or a label, the photo is sent to Google&apos;s Gemini AI to read the bottle names and fill levels.</Text>
          <Text variant="body">We shrink the photo and remove location data first. Nothing else about you is sent.</Text>
        </View>
      </Sheet>
      <Sheet visible={info === 'privacy'} onClose={() => setInfo(null)} title="Privacy">
        <View style={styles.sheet}>
          <Text variant="body">Your bar is private unless you choose Friends or Public on the Friends tab.</Text>
          <Text variant="body">Drinkpicks never sells your data and never sells alcohol. Stores you pick sell and deliver.</Text>
          <Text variant="body">If Share usage stats is on, the app counts which screens and features are used, under a random id that is not linked to your account. No names, emails, drink names or locations. Turn it off at any time on this screen.</Text>
          <Text variant="body">You can export your data or delete it at any time on this screen.</Text>
        </View>
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ride: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  center: { textAlign: 'center' },
  sheet: { gap: 12 },
});
