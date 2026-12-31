import { DMSerifDisplay_400Regular } from '@expo-google-fonts/dm-serif-display/400Regular';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { useFonts } from 'expo-font';
import { DarkTheme, Stack, ThemeProvider, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { openExpoDb } from '@/data/expo-db';
import { migrate } from '@/data/migrations';
import { ErrorNote } from '@/design/components/Empty';
import { ToastHost } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { startAnalytics, trackScreen } from '@/lib/analytics';
import { installCrashHandler, reportCrash } from '@/lib/crash';
import { Button } from '@/design/components/Button';
import { Text } from '@/design/components/Text';
import type { ErrorBoundaryProps } from 'expo-router';
import { useCloudBackup } from '@/features/backup/useCloudBackup';
import { useAuthLinkRedirect } from '@/features/account/useAuthLinkRedirect';
import { useSignInAlerts } from '@/features/account/useSignInAlerts';
import { useNativeExtras } from '@/features/extras/useNativeExtras';
import { useHouseholdSync } from '@/features/household/useHouseholdSync';
import { AppLock } from '@/features/lock/AppLock';
import { UpdateGate } from '@/features/update/UpdateGate';
import { savePushDevice } from '@/lib/push-device';
import { useSession } from '@/lib/supabase';
import { rescheduleWeekendReminder, scheduleHolidayReminders, scheduleMonthlyRecap, useReminderRouting } from '@/lib/notifications';
import { useStore } from '@/state/store';
import { forgetAllBottlePhotos } from '@/lib/bottle-photos';

SplashScreen.preventAutoHideAsync().catch(() => {});
installCrashHandler();
// Bottle photos older builds kept are never used now (a photo only identifies the bottle): delete them.
forgetAllBottlePhotos();

/** Shown instead of a white screen if a screen crashes. Sends a crash report (if allowed). */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    void reportCrash(error, false);
  }, [error]);
  return (
    <View style={[styles.error, { gap: 16, padding: 32 }]}>
      <Text variant="title" accessibilityRole="header" style={{ textAlign: 'center' }}>Something went wrong</Text>
      <Text variant="secondary" style={{ textAlign: 'center' }}>Your bar is safe on this phone. Try again, and if it keeps happening, send feedback from Settings.</Text>
      <Button label="Try again" onPress={retry} />
    </View>
  );
}

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.ink, card: colors.ink, text: colors.cream, primary: colors.brass, border: colors.line },
};

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ DMSerifDisplay_400Regular, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  const ready = useStore((s) => s.ready);
  const profile = useStore((s) => s.profile);
  const version = useStore((s) => s.version);
  const db = useStore((s) => s.db);
  const [error, setError] = useState<string | null>(null);
  const allowed = !!profile?.ageConfirmedAt && !!profile?.onboarded;

  // Keep exactly one weekend reminder queued; re-check after every write.
  useEffect(() => {
    if (db && allowed) rescheduleWeekendReminder(db).catch(() => {});
  }, [db, allowed, version]);
  // Holiday party nudges (Super Bowl, Fourth of July, New Year's Eve), a week ahead. Once per launch is enough.
  useEffect(() => {
    if (allowed) scheduleHolidayReminders().catch(() => {});
    if (allowed) scheduleMonthlyRecap().catch(() => {});
  }, [allowed]);
  useReminderRouting(allowed && ready);
  // Public party alerts reach this phone once someone is signed in and allowed notifications.
  const signedInAs = useSession()?.user.id;
  useEffect(() => {
    if (allowed && signedInAs) void savePushDevice();
  }, [allowed, signedInAs]);
  // Cloud backup for signed-in people (Settings can turn it off).
  useCloudBackup(allowed && ready);
  // A heads-up when the account was signed in somewhere new.
  useSignInAlerts(allowed && ready);
  // Shared household bar: swap changes with the people you live with.
  useHouseholdSync(allowed && ready);
  // Home screen widget, party-day countdown and answers from the iMessage app.
  useNativeExtras(ready, allowed);
  // Links from "Confirm your email" and "Reset your password" emails.
  useAuthLinkRedirect(ready && !!profile?.ageConfirmedAt);

  // Usage analytics (no personal data; Settings can turn it off). Starts once past the age gate.
  const segments = useSegments();
  const screenKey = segments.join('/');
  useEffect(() => {
    if (allowed && ready) startAnalytics();
  }, [allowed, ready]);
  useEffect(() => {
    if (allowed && ready && screenKey) trackScreen(screenKey.split('/'));
  }, [allowed, ready, screenKey]);

  useEffect(() => {
    (async () => {
      try {
        const db = await openExpoDb();
        await migrate(db);
        await useStore.getState().init(db);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    })();
  }, []);

  useEffect(() => {
    if ((fontsLoaded && ready) || error) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded, ready, error]);

  if (error) {
    return (
      <View style={styles.error}>
        <ErrorNote message={`Drinkpicks could not open its data. ${error}`} />
      </View>
    );
  }
  if (!fontsLoaded || !ready) return null;

  // 21+ gate (allowed, above): nothing but Welcome until the user confirms age and finishes setup.
  return (
    <ThemeProvider value={theme}>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.ink } }}>
        <Stack.Protected guard={!allowed}>
          <Stack.Screen name="welcome" />
        </Stack.Protected>
        <Stack.Protected guard={!!profile?.ageConfirmedAt}>
          <Stack.Screen name="sign-in" />
          <Stack.Screen name="auth" />
        </Stack.Protected>
        <Stack.Protected guard={allowed}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="bottle/[id]" />
          <Stack.Screen name="add-bottle" />
          <Stack.Screen name="weekend-check" />
          <Stack.Screen name="cocktails" />
          <Stack.Screen name="wrapped" />
          <Stack.Screen name="batch" />
          <Stack.Screen name="gift/[id]" />
          <Stack.Screen name="settings" />
          <Stack.Screen name="party/new" />
          <Stack.Screen name="party/plan-ai" />
          <Stack.Screen name="party/[id]/index" />
          <Stack.Screen name="party/[id]/claim/[itemId]" />
          <Stack.Screen name="party/[id]/extras" />
          <Stack.Screen name="party/[id]/tasting" />
          <Stack.Screen name="party/[id]/share" />
          <Stack.Screen name="party/[id]/drinks-set" />
          <Stack.Screen name="party/[id]/invite/edit" />
          <Stack.Screen name="party/[id]/invite/send" />
          <Stack.Screen name="party/[id]/invite/guests" />
          <Stack.Screen name="party/[id]/invite/after" />
          <Stack.Screen name="invite/[token]" />
          <Stack.Screen name="p/[token]" />
          <Stack.Screen name="cohost/[code]" />
          <Stack.Screen name="lists" />
          <Stack.Screen name="public-party/[id]" />
          <Stack.Screen name="my-requests" />
          <Stack.Screen name="trending" />
          <Stack.Screen name="admin-reports" />
          <Stack.Screen name="party/past/[id]" />
          <Stack.Screen name="friend/[id]" />
          <Stack.Screen name="wishlist" />
          <Stack.Screen name="tried" />
          <Stack.Screen name="privacy" />
          <Stack.Screen name="devices" />
          <Stack.Screen name="paywall" />
          <Stack.Screen name="household" />
          <Stack.Screen name="household/[code]" />
        </Stack.Protected>
      </Stack>
      <AppLock enabled={allowed} />
      {/* "Please update": a card for a newer version, a full screen below the supported minimum. */}
      <UpdateGate enabled={allowed} />
      <ToastHost />
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({ error: { flex: 1, backgroundColor: colors.ink, justifyContent: 'center', padding: 20 } });
