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
import { BackupSection } from '@/features/backup/BackupSection';
import { LockSection } from '@/features/lock/LockSection';
import { colors } from '@/design/tokens';
import { hhmmLabel, NOTIFY_DAY_NAMES, shortDate } from '@/lib/format';
import { askReminderPermission, claimRemindersOn, setClaimRemindersOn } from '@/lib/notifications';
import { pushPermission, type PushPermission } from '@/lib/push';
import { deleteMyAccount, isSupabaseOn, signOut, signOutEverywhere, useSession } from '@/lib/supabase';
import { useStore } from '@/state/store';
import { isAnalyticsOn, setAnalyticsOn } from '@/lib/analytics';
import { isDemoAI } from '@/lib/ai-client';
import { PURCHASES_ON, STORE_OFFERS_ON } from '@/lib/flags';
import { sendFeedback } from '@/lib/crash';
import { CREDITS_URL, PRIVACY_URL, SUPPORT_EMAIL, SUPPORT_URL, TERMS_URL } from '@/lib/links';
import { amIAdmin, unblockUser } from '@/lib/community';
import type { HiddenContent } from '@/data/types';
import * as WebBrowser from 'expo-web-browser';
import { forgetAllBottlePhotos } from '@/lib/bottle-photos';
import { OFF_ATTRIBUTION } from '@/lib/barcode';

const TIMES = ['09:00', '12:00', '17:00', '18:00', '19:00', '20:00'] as const;
const DAYS = [1, 2, 3, 4, 5, 6, 7] as const;

type Info = 'photos' | 'privacy' | 'feedback' | null;

export default function Settings() {
  const { profile, mutate } = useStore();
  const session = useSession();
  const [name, setName] = useState(profile?.name ?? '');
  const [city, setCity] = useState(profile?.city ?? '');
  const [hidden, setHidden] = useState<HiddenContent[]>([]);
  const version = useStore((s) => s.version);
  const [info, setInfo] = useState<Info>(null);
  const [busy, setBusy] = useState(false);
  const [stats, setStats] = useState(true);
  const [fbText, setFbText] = useState('');
  const [partyReminders, setPartyReminders] = useState(true);
  // Party alerts: guests answering, bottles claimed, host notes. iOS owns the switch once asked.
  const [alerts, setAlerts] = useState<PushPermission | null>(null);
  useEffect(() => {
    pushPermission().then(setAlerts).catch(() => {});
  }, []);
  async function turnOnAlerts() {
    if (alerts === 'denied') {
      Linking.openSettings();
      return;
    }
    await askReminderPermission();
    setAlerts(await pushPermission());
  }
  useEffect(() => {
    claimRemindersOn().then(setPartyReminders).catch(() => {});
  }, []);
  const [fbReply, setFbReply] = useState('');
  const [fbBusy, setFbBusy] = useState(false);
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    if (session) amIAdmin().then(setAdmin);
  }, [session]);
  const submitFeedback = async () => {
    setFbBusy(true);
    const ok = await sendFeedback(fbText, fbReply || null);
    setFbBusy(false);
    if (ok) {
      setFbText('');
      setFbReply('');
      setInfo(null);
      toast('Thanks. We read every note.');
    } else toast('Could not send. Check your connection and try again.', 'warn');
  };
  useEffect(() => {
    isAnalyticsOn().then(setStats);
  }, []);
  useEffect(() => {
    const db = useStore.getState().db;
    if (db) repo.listHidden(db).then(setHidden);
  }, [version]);
  const unhideOne = async (h: HiddenContent) => {
    try {
      if (h.blocked && h.kind === 'user') await unblockUser(h.target);
      await mutate((db) => repo.unhide(db, h.id));
      toast(h.blocked ? 'Unblocked' : 'Shown again');
    } catch {
      toast('Could not undo that. Check your connection.', 'warn');
    }
  };
  const toggleStats = (on: boolean) => {
    setStats(on);
    setAnalyticsOn(on).then(() => toast(on ? 'Thanks. Usage stats are on.' : 'Usage stats are off. Nothing more is sent.'));
  };
  if (!profile) return <Screen>{null}</Screen>;

  const saveName = () => {
    const n = name.trim();
    if (n && n !== profile.name) mutate((db) => repo.updateProfile(db, { name: n })).then(() => toast('Name saved'));
  };
  const saveCity = () => {
    const c = city.trim() || null;
    if (c !== (profile.city ?? null)) mutate((db) => repo.updateProfile(db, { city: c })).then(() => toast('City saved'));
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
          forgetAllBottlePhotos();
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
          forgetAllBottlePhotos();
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

  function signOutAll() {
    Alert.alert('Sign out everywhere?', 'Every phone, iPad and browser signed in to your account is signed out, this one too. Your bar stays on each phone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out everywhere',
        style: 'destructive',
        onPress: async () => {
          try {
            await signOutEverywhere();
            toast('Signed out everywhere.');
          } catch {
            toast('Could not sign out everywhere. Check your connection and try again.', 'warn');
          }
        },
      },
    ]);
  }

  return (
    <Screen>
      <BackLink label="My Bar" />
      <Text variant="title" accessibilityRole="header">
        Settings
      </Text>

      <SectionTitle title="You" />
      <Field label="Name" value={name} onChangeText={setName} onBlur={saveName} onSubmitEditing={saveName} returnKeyType="done" accessibilityLabel="Your name" />
      <Field label="City (optional)" value={city} onChangeText={setCity} onBlur={saveCity} onSubmitEditing={saveCity} returnKeyType="done" maxLength={60} placeholder="Houston" hint="For Trending near you. A public crowd list shows it too." />
      <Group>
        <InfoRow label="21 or older" value={profile.ageConfirmedAt ? `Confirmed ${shortDate(profile.ageConfirmedAt)}` : 'Not confirmed'} last />
      </Group>

      <SectionTitle title="Account" />
      {isSupabaseOn() ? (
        session ? (
          <>
            <Group>
              <InfoRow label="Signed in as" value={session.user.email ?? 'Email account'} />
              <InfoRow label="Household bar" value="Share with who you live with" onPress={() => router.push('/household')} />
              {STORE_OFFERS_ON ? <InfoRow label="For liquor stores" value="Offer to fill party lists" onPress={() => router.push('/stores')} /> : null}
              <InfoRow label="Signed-in devices" onPress={() => router.push('/devices')} last={!admin} />
              {admin ? <InfoRow label="Review reports" value="Team only" onPress={() => router.push('/admin-reports')} last /> : null}
            </Group>
            <BackupSection />
            <Button kind="secondary" label="Sign out" onPress={doSignOut} />
            <Button kind="ghost" small label="Sign out on all devices" onPress={signOutAll} accessibilityHint="Signs out every phone and browser on your account" />
            <Button kind="ghost" small icon="trash" label="Delete my account" onPress={deleteAccount} disabled={busy} />
          </>
        ) : (
          <>
            <Text variant="secondary">Sign in to share party links, copy crowd lists, see trending drinks and back up your bar. Without an account, your bar stays on this phone only.</Text>
            <Button kind="secondary" label="Sign in or make an account" onPress={() => router.push('/sign-in')} />
          </>
        )
      ) : (
        <Text variant="secondary">Accounts are coming. Your bar is saved on this phone.</Text>
      )}

      <SectionTitle title="Privacy and security" />
      <LockSection />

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

      <SectionTitle title="Party invites" />
      {alerts && alerts !== 'granted' ? (
        <Card>
          <Text variant="h3">Party alerts are off</Text>
          <Text variant="bodySm">Turn them on to hear when guests answer, claim a bottle or ask to come, and when a host posts a note or changes the party.</Text>
          <Button small icon="bell" label={alerts === 'denied' ? 'Open iPhone Settings' : 'Turn on'} onPress={turnOnAlerts} />
        </Card>
      ) : null}
      <Group>
        <ToggleRow
          label="Bottle reminders"
          hint="The Friday before a party, a reminder to pick up the bottles you claimed."
          value={partyReminders}
          onChange={(on) => {
            setPartyReminders(on);
            setClaimRemindersOn(on).catch(() => {});
          }}
          last
        />
      </Group>
      <Text variant="caption">
        Email: add your email when you answer an invite, and the host can send you notes. Calendar: tap Add to Calendar on an invite you said Going to.
      </Text>

      <SectionTitle title="Sound and touch" />
      <Group>
        <ToggleRow label="Sounds" value={profile.soundOn} onChange={(v) => mutate((db) => repo.updateProfile(db, { soundOn: v }))} />
        <ToggleRow label="Haptics" value={profile.hapticsOn} onChange={(v) => mutate((db) => repo.updateProfile(db, { hapticsOn: v }))} last />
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
        <InfoRow label="Privacy at a glance" onPress={() => router.push('/privacy')} />
        {isDemoAI() ? null : <InfoRow label="How Picks AI uses your photos" onPress={() => setInfo('photos')} />}
        <InfoRow label="Privacy" onPress={() => setInfo('privacy')} />
        <ToggleRow label="Share usage and crash stats" value={stats} onChange={toggleStats} hint="Which features get used and crash reports, with no name, email or drink names. Helps us plan updates." />
        <InfoRow label={busy ? 'Exporting…' : 'Export my data (JSON)'} onPress={busy ? undefined : exportData} />
        <InfoRow label="Delete all my data" valueColor={colors.wineRose} onPress={deleteData} last />
      </Group>

      {hidden.length ? (
        <>
          <SectionTitle title="Hidden and blocked" />
          <Group>
            {hidden.map((h, i) => (
              <InfoRow
                key={h.id}
                label={h.label || (h.kind === 'user' ? 'A person' : 'A list')}
                value={h.blocked ? 'Unblock' : 'Show again'}
                valueColor={colors.brass}
                onPress={() => unhideOne(h)}
                last={i === hidden.length - 1}
              />
            ))}
          </Group>
        </>
      ) : null}

      <SectionTitle title="Help" />
      <Group>
        <InfoRow label="Send feedback" onPress={() => setInfo('feedback')} />
        <InfoRow label="Email support" value={SUPPORT_EMAIL} onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`).catch(() => toast(`Email us at ${SUPPORT_EMAIL}`))} />
        <InfoRow label="Support" onPress={() => WebBrowser.openBrowserAsync(SUPPORT_URL)} />
        <InfoRow label="Terms of Use" onPress={() => WebBrowser.openBrowserAsync(TERMS_URL)} />
        <InfoRow label="Privacy Policy" onPress={() => WebBrowser.openBrowserAsync(PRIVACY_URL)} />
        <InfoRow label="Photo credits" onPress={() => WebBrowser.openBrowserAsync(CREDITS_URL)} last />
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
      <Text variant="caption" style={styles.center}>
        {OFF_ATTRIBUTION} Other photos from Wikimedia Commons (CC BY, CC BY-SA), see Photo credits. Brand names and labels belong to their owners.
      </Text>

      <Sheet visible={info === 'photos'} onClose={() => setInfo(null)} title="How Picks AI uses your photos">
        <View style={styles.sheet}>
          <Text variant="body">When you snap your shelf or a label, the photo is sent to Google&apos;s Gemini AI to read the bottle names and fill levels.</Text>
          <Text variant="body">We shrink the photo and remove location data first. Nothing else about you is sent.</Text>
        </View>
      </Sheet>
      <Sheet visible={info === 'privacy'} onClose={() => setInfo(null)} title="Privacy">
        <View style={styles.sheet}>
          <Text variant="body">Your bar is saved on this phone. If you sign in, a backup copy is kept with your account so a new phone can get it back. Other users cannot see it, and Back up my bar turns it off. A household bar is shared with the people in it, but never what you paid. Share my bar on the Friends tab sends it only when you tap it.</Text>
          <Text variant="body">Drinkpicks never sells your data, and it does not sell drinks or alcohol. It helps you know what to get. You buy drinks yourself at a store near you.</Text>
          <Text variant="body">A party link or public crowd list shows the drink list and your first name. It never shows guest names, your bar or your address. A public list also shows your city if you add it. Stop sharing at any time.</Text>
          <Text variant="body">A party invite is kept on our server with your guests&apos; answers and photos. People with the link can see it. The full address shows only to guests who answer Going or Maybe.</Text>
          <Text variant="body">If Share usage stats is on, the app counts which screens and features are used, under a random id that is not linked to your account. No names, emails, drink names or locations. If the app crashes, it sends an error report, saved with your account if you are signed in. The same switch turns both off.</Text>
          <Text variant="body">On this screen you can export or erase what is on this phone. Delete my account deletes what is saved with it on our server too.</Text>
        </View>
      </Sheet>
      <Sheet visible={info === 'feedback'} onClose={() => setInfo(null)} title="Send feedback">
        <View style={styles.sheet}>
          <Field label="What should we know?" value={fbText} onChangeText={setFbText} multiline maxLength={2000} placeholder="A bug, an idea, anything" style={{ minHeight: 120 }} />
          <Field label="Email for a reply (optional)" value={fbReply} onChangeText={setFbReply} autoCapitalize="none" keyboardType="email-address" maxLength={200} />
          <Button label="Send" onPress={submitFeedback} loading={fbBusy} disabled={fbText.trim().length < 3} />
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
