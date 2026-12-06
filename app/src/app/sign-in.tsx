import { router } from 'expo-router';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import * as repo from '@/data/repos';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Field } from '@/design/components/Field';
import { GoogleButton } from '@/design/components/GoogleButton';
import { Segmented } from '@/design/components/Segmented';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { successHaptic, warnHaptic } from '@/lib/feel';
import { authErrorText, EMAIL_RE, googleSignInOn, isSupabaseOn, MIN_PASSWORD, signInWithApple, signInWithGoogle, supabase } from '@/lib/supabase';
import { providerErrorText } from '@/lib/sign-in-errors';
import { AUTH_REDIRECT, resendConfirm, sendPasswordReset } from '@/lib/auth-links';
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
  const [noteDetail, setNoteDetail] = useState<string | null>(null);
  // Apple and Google errors show under their buttons, email errors under the form: next to what was tapped.
  const [noteAt, setNoteAt] = useState<'social' | 'email'>('email');
  useEffect(() => {
    if (note) AccessibilityInfo.announceForAccessibility(note);
  }, [note]);

  const emailOk = EMAIL_RE.test(email.trim());
  const valid = emailOk && password.length >= MIN_PASSWORD;
  // After "Email not confirmed": offer to send the link again.
  const [canResend, setCanResend] = useState(false);
  const [linkBusy, setLinkBusy] = useState(false);

  async function emailLink(kind: 'reset' | 'confirm') {
    setNoteAt('email');
    setNoteDetail(null);
    if (!emailOk) {
      warnHaptic();
      setNote('Type your email above first.');
      return;
    }
    setLinkBusy(true);
    try {
      if (kind === 'reset') await sendPasswordReset(email);
      else await resendConfirm(email);
      successHaptic();
      setCanResend(false);
      setNote(
        kind === 'reset'
          ? 'If this email has an account, a reset link is on its way. Open it on this iPhone. It works for 1 hour.'
          : 'We sent the link again. Open it on this iPhone.',
      );
    } catch (e) {
      warnHaptic();
      setNote(authErrorText(e instanceof Error ? e.message : String(e)));
    } finally {
      setLinkBusy(false);
    }
  }
  const [appleOk, setAppleOk] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'ios') AppleAuthentication.isAvailableAsync().then(setAppleOk).catch(() => setAppleOk(false));
  }, []);

  async function google() {
    setNote(null);
    setNoteDetail(null);
    try {
      const r = await signInWithGoogle();
      if (!r) return;
      successHaptic();
      toast('Signed in');
      await enterApp(r.name ?? 'Friend');
    } catch (e) {
      warnHaptic();
      const err = providerErrorText('Google', e);
      setNoteAt('social');
      setNote(err.text);
      setNoteDetail(err.detail);
    }
  }

  // One Apple sheet at a time: a second tap while the sheet opens makes iOS fail the first request.
  const appleBusy = useRef(false);
  async function apple() {
    if (appleBusy.current) return;
    appleBusy.current = true;
    setNote(null);
    setNoteDetail(null);
    try {
      const r = await signInWithApple();
      if (!r) return;
      successHaptic();
      toast('Signed in');
      await enterApp(r.name ?? 'Friend');
    } catch (e) {
      warnHaptic();
      const err = providerErrorText('Apple', e);
      setNoteAt('social');
      setNote(err.text);
      setNoteDetail(err.detail);
    } finally {
      appleBusy.current = false;
    }
  }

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
    setNoteDetail(null);
    setCanResend(false);
    try {
      const creds = { email: email.trim().toLowerCase(), password };
      if (mode === 'signup') {
        const { data, error } = await sb.auth.signUp({ ...creds, options: { emailRedirectTo: AUTH_REDIRECT } });
        if (error) throw error;
        if (!data.session) {
          setNoteAt('email');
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
      setNoteAt('email');
      const m = e instanceof Error ? e.message : String(e);
      setCanResend(m.toLowerCase().includes('email not confirmed'));
      setNote(authErrorText(m));
    } finally {
      setBusy(false);
    }
  }

  const noteBox = (
    <View style={styles.note} accessibilityLiveRegion="polite">
      <Text variant="body" style={{ color: colors.wineRose }}>
        {note}
      </Text>
      {noteDetail ? (
        <Text variant="caption" selectable>
          {noteDetail}
        </Text>
      ) : null}
    </View>
  );

  if (!isSupabaseOn()) {
    return (
      <Screen footer={<Button label="Use Drinkpicks without an account" onPress={() => router.back()} />}>
        <BackLink label="Back" />
        <Text variant="title" accessibilityRole="header">
          Use Drinkpicks on this phone
        </Text>
        <Card>
          <Text variant="body">Accounts are not available in this build.</Text>
          <Text variant="secondary">Your bar is saved on this phone.</Text>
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
        <Text variant="secondary">Your bar stays private unless you share it. An account lets you share party links and lists.</Text>
      </View>
      {appleOk ? (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
          cornerRadius={14}
          style={styles.apple}
          onPress={apple}
        />
      ) : null}
      {googleSignInOn ? (
        <GoogleButton onPress={google} />
      ) : null}
      {note && noteAt === 'social' ? noteBox : null}
      {appleOk || googleSignInOn ? <Text variant="caption" style={styles.center}>or use your email</Text> : null}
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
      {mode === 'signin' ? (
        <View style={styles.links}>
          <Button kind="ghost" small label="Forgot password?" onPress={() => emailLink('reset')} loading={linkBusy && !canResend} accessibilityHint="Emails you a link to choose a new password" />
          {canResend ? <Button kind="ghost" small label="Send the confirm link again" onPress={() => emailLink('confirm')} loading={linkBusy} /> : null}
        </View>
      ) : null}
      {note && noteAt === 'email' ? noteBox : null}
      <Text variant="caption">By continuing you agree to the Terms, which ban abuse, hate and harassment. See Settings for the Terms and Privacy Policy.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({ head: { gap: 6 }, apple: { height: 52, width: '100%' }, center: { textAlign: 'center' }, note: { gap: 4 }, links: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignSelf: 'flex-start' } });
