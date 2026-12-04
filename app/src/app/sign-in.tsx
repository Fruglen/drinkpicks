import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import * as repo from '@/data/repos';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Field } from '@/design/components/Field';
import { Segmented } from '@/design/components/Segmented';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { successHaptic, warnHaptic } from '@/lib/feel';
import { authErrorText, EMAIL_RE, isSupabaseOn, MIN_PASSWORD, supabase } from '@/lib/supabase';
import { useStore } from '@/state/store';

type Mode = 'signin' | 'signup';

export default function SignIn() {
  const mutate = useStore((s) => s.mutate);
  const currentName = useStore((s) => s.profile?.name ?? '');
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const valid = EMAIL_RE.test(email.trim()) && password.length >= MIN_PASSWORD;

  async function enterApp(name: string) {
    // Keep the name the user already set (signing in from Settings).
    await mutate((db) => repo.updateProfile(db, { name: currentName || name, onboarded: true }));
    router.replace('/bar');
  }

  async function submit() {
    const sb = supabase();
    if (!sb || !valid) return;
    setBusy(true);
    setNote(null);
    try {
      const creds = { email: email.trim().toLowerCase(), password };
      if (mode === 'signup') {
        const { data, error } = await sb.auth.signUp({ ...creds, options: { emailRedirectTo: 'drinkpicks://sign-in' } });
        if (error) throw error;
        if (!data.session) {
          setNote('Check your email and tap the link to confirm. Then come back here and sign in.');
          setMode('signin');
          return;
        }
      } else {
        const { error } = await sb.auth.signInWithPassword(creds);
        if (error) throw error;
      }
      successHaptic();
      toast('Signed in');
      await enterApp(creds.email.split('@')[0]);
    } catch (e) {
      warnHaptic();
      setNote(authErrorText(e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy(false);
    }
  }

  if (!isSupabaseOn()) {
    return (
      <Screen footer={<Button label="Use Drinkpicks without an account" onPress={() => router.back()} />}>
        <BackLink label="Back" />
        <Text variant="title" accessibilityRole="header">
          Accounts are coming
        </Text>
        <Card>
          <Text variant="body">Sign-in is not switched on in this build yet.</Text>
          <Text variant="secondary">Your bar is saved on this phone. It will move to your account when sign-in arrives.</Text>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen footer={<Button label={mode === 'signin' ? 'Sign in' : 'Create account'} onPress={submit} loading={busy} disabled={!valid} />}>
      <BackLink label="Back" />
      <View style={styles.head}>
        <Text variant="title" accessibilityRole="header">
          {mode === 'signin' ? 'Sign in' : 'Create your account'}
        </Text>
        <Text variant="secondary">Use your email. Your bar stays private unless you share it.</Text>
      </View>
      <Segmented options={['signin', 'signup'] as const} value={mode} onChange={setMode} labels={{ signin: 'Sign in', signup: 'New account' }} />
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
      <Field
        label="Password"
        hint={`At least ${MIN_PASSWORD} characters`}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
        textContentType={mode === 'signin' ? 'password' : 'newPassword'}
        onSubmitEditing={submit}
      />
      {note ? (
        <Text variant="body" style={{ color: colors.wineRose }} accessibilityLiveRegion="polite">
          {note}
        </Text>
      ) : null}
      <Text variant="caption">Sign in with Apple and Google come later.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({ head: { gap: 6 } });
