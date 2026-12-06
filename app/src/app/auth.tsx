// Where sign-in email links land (drinkpicks://auth#...): "Confirm your email" signs you in,
// "Reset your password" signs you in and asks for a new password. Old or used links say so in plain words.
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, StyleSheet, View } from 'react-native';
import * as repo from '@/data/repos';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Field } from '@/design/components/Field';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { successHaptic, warnHaptic } from '@/lib/feel';
import { markHandled, parseAuthLink, setNewPassword, signInFromLink, takePendingAuthLink, type AuthLink } from '@/lib/auth-links';
import { authErrorText, MIN_PASSWORD } from '@/lib/supabase';
import { useStore } from '@/state/store';

type Step = { at: 'working' } | { at: 'new-password' } | { at: 'problem'; text: string };

export default function AuthLinkScreen() {
  const url = Linking.useLinkingURL();
  const mutate = useStore((s) => s.mutate);
  const currentName = useStore((s) => s.profile?.name ?? '');
  const onboarded = useStore((s) => !!s.profile?.onboarded);
  const [step, setStep] = useState<Step>({ at: 'working' });
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const handled = useRef<string | null>(null);

  async function enterApp(email: string | null) {
    await mutate((db) => repo.updateProfile(db, { name: currentName || (email ?? '').split('@')[0] || 'Friend', onboarded: true }));
    router.replace('/bar');
  }

  // A link handed over by the redirect hook wins; else the URL that opened the app.
  const [handed] = useState(() => takePendingAuthLink());
  const link: AuthLink | null = useMemo(() => handed ?? parseAuthLink(url), [handed, url]);
  const linkProblem = !link ? 'That link did not work. Try again, or ask for a new one below.' : link.kind === 'error' ? link.text : null;

  useEffect(() => {
    // This screen has the link now: leaving /auth must not bounce back here.
    markHandled(url);
    if (!link || link.kind !== 'session') {
      if (link) warnHaptic();
      return;
    }
    if (handled.current === link.accessToken) return;
    handled.current = link.accessToken;
    (async () => {
      try {
        const { email } = await signInFromLink(link);
        if (link.type === 'recovery') {
          setStep({ at: 'new-password' });
          AccessibilityInfo.announceForAccessibility('Signed in. Choose a new password.');
          return;
        }
        successHaptic();
        toast(link.type === 'signup' ? 'Email confirmed. You are signed in.' : 'Signed in');
        await enterApp(email);
      } catch (e) {
        warnHaptic();
        setStep({ at: 'problem', text: authErrorText(e instanceof Error ? e.message : String(e)) });
      }
    })();
    // enterApp reads the latest store values; the same link runs once (guarded above).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [link, url]);

  async function save() {
    if (password.length < MIN_PASSWORD) return;
    setBusy(true);
    setNote(null);
    try {
      await setNewPassword(password);
      successHaptic();
      toast('New password saved');
      await enterApp(null);
    } catch (e) {
      warnHaptic();
      const m = e instanceof Error ? e.message : String(e);
      setNote(m.toLowerCase().includes('different from the old') ? 'Pick a password you have not used here before.' : authErrorText(m));
    } finally {
      setBusy(false);
    }
  }

  const shown: Step = linkProblem ? { at: 'problem', text: linkProblem } : step;

  if (shown.at === 'working') {
    return (
      <Screen>
        <View style={styles.center} accessibilityLabel="Signing you in">
          <ActivityIndicator color={colors.brass} />
          <Text variant="secondary">Signing you in…</Text>
        </View>
      </Screen>
    );
  }

  if (shown.at === 'new-password') {
    return (
      <Screen footer={<Button label="Save new password" onPress={save} loading={busy} disabled={password.length < MIN_PASSWORD} />}>
        <Text variant="title" accessibilityRole="header">
          Choose a new password
        </Text>
        <Text variant="secondary">You are signed in. Pick a new password for next time.</Text>
        <Field
          label="New password"
          hint={`At least ${MIN_PASSWORD} characters`}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          onSubmitEditing={save}
        />
        {note ? (
          <Text variant="body" style={{ color: colors.wineRose }} accessibilityLiveRegion="polite">
            {note}
          </Text>
        ) : null}
      </Screen>
    );
  }

  return (
    <Screen footer={<Button label="Back to sign in" onPress={() => router.replace('/sign-in')} />}>
      {onboarded ? <BackLink label="Back" /> : null}
      <Text variant="title" accessibilityRole="header">
        Link did not work
      </Text>
      <Card>
        <Text variant="body" accessibilityLiveRegion="polite">
          {shown.text}
        </Text>
        <Text variant="secondary">On the sign-in screen, tap Forgot password to get a new link. Open it on this iPhone.</Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({ center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingTop: 120 } });
