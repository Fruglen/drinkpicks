// Household bar (round 3, item 34): one bar for the people you live with.
// Start one and share the code, or join with a code (or a drinkpicks://household/{code} link).
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Share, StyleSheet, View } from 'react-native';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { ErrorNote } from '@/design/components/Empty';
import { Field } from '@/design/components/Field';
import { Group, InfoRow, SectionTitle } from '@/design/components/Rows';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { syncHouseholdNow } from '@/features/household/useHouseholdSync';
import { NeedsAccount } from '@/lib/community';
import { successHaptic, warnHaptic } from '@/lib/feel';
import { plural } from '@/lib/format';
import {
  createHousehold,
  getHousehold,
  householdLink,
  joinErrorText,
  joinHousehold,
  leaveHousehold,
  newJoinCode,
  normalizeCode,
  prettyCode,
  renameHousehold,
  type Household,
} from '@/lib/household';
import { useStore } from '@/state/store';

export default function HouseholdScreen() {
  const params = useLocalSearchParams<{ code?: string }>();
  const db = useStore((s) => s.db);
  const myName = useStore((s) => s.profile?.name ?? '');
  const bottles = useStore((s) => s.bar.filter((b) => !b.isSample).length);
  const [state, setState] = useState<'loading' | 'signed-out' | 'none' | 'in' | 'error'>('loading');
  const [hh, setHh] = useState<Household | null>(null);
  const [name, setName] = useState('');
  const [shake, setShake] = useState(0);
  const [code, setCode] = useState(params.code ? normalizeCode(params.code) : '');
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const show = useCallback((h: Household | null) => {
    setHh(h);
    setName(h?.name ?? '');
    setState(h ? 'in' : 'none');
  }, []);
  const showError = useCallback((e: unknown) => setState(e instanceof NeedsAccount ? 'signed-out' : 'error'), []);
  const load = useCallback(() => getHousehold().then(show, showError), [show, showError]);

  useEffect(() => {
    let alive = true;
    getHousehold().then(
      (h) => alive && show(h),
      (e) => alive && showError(e),
    );
    return () => {
      alive = false;
    };
  }, [show, showError]);

  async function start() {
    if (!db) return;
    setBusy('start');
    setNote(null);
    try {
      await createHousehold(db, 'Our bar', myName);
      await syncHouseholdNow();
      successHaptic();
      toast('Household bar started');
      await load();
    } catch (e) {
      warnHaptic();
      setNote(e instanceof Error && e.message.includes('Too many') ? 'Too many tries. Try again in an hour.' : 'Could not start it. Check your connection and try again.');
    } finally {
      setBusy(null);
    }
  }

  async function join() {
    if (!db || normalizeCode(code).length !== 10) return;
    setBusy('join');
    setNote(null);
    try {
      await joinHousehold(db, code, myName);
      await syncHouseholdNow();
      successHaptic();
      toast('You joined the household bar');
      await load();
    } catch (e) {
      warnHaptic();
      setShake((n) => n + 1);
      setNote(e instanceof Error ? joinErrorText(e.message) : 'Could not join. Try again.');
    } finally {
      setBusy(null);
    }
  }

  async function shareInvite() {
    if (!hh) return;
    const c = prettyCode(hh.joinCode);
    await Share.share({
      message: `Join our bar on Drinkpicks so we both see what we have. Open ${householdLink(hh.joinCode)} or type the code ${c} in Drinkpicks: Settings, Household bar.`,
    });
  }

  async function copyCode() {
    if (!hh) return;
    await Clipboard.setStringAsync(prettyCode(hh.joinCode));
    toast('Code copied');
  }

  function newCode() {
    Alert.alert('Make a new code?', 'The old code stops working. People already in the household stay in.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'New code',
        onPress: async () => {
          try {
            const c = await newJoinCode();
            setHh((h) => (h ? { ...h, joinCode: c } : h));
            toast('New code ready');
          } catch {
            toast('Could not make a new code');
          }
        },
      },
    ]);
  }

  async function saveName() {
    if (!hh || name.trim() === hh.name) return;
    try {
      await renameHousehold(hh.id, name);
      setHh({ ...hh, name: name.trim() || 'Our bar' });
    } catch {
      toast('Could not save the name');
    }
  }

  async function syncNow() {
    setBusy('sync');
    await syncHouseholdNow();
    setBusy(null);
    toast('Up to date');
  }

  function leave() {
    if (!db) return;
    Alert.alert('Leave the household bar?', 'You keep a copy of every bottle on this phone. Changes stop going both ways.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: async () => {
          try {
            await leaveHousehold(db);
            toast('You left the household bar');
            await load();
          } catch {
            toast('Could not leave. Check your connection.');
          }
        },
      },
    ]);
  }

  const noteBox = note ? (
    <Text variant="body" style={{ color: colors.wineRose }} accessibilityLiveRegion="polite">
      {note}
    </Text>
  ) : null;

  if (state === 'loading') {
    return (
      <Screen>
        <BackLink label="Settings" />
        <Text variant="title" accessibilityRole="header">Household bar</Text>
        <Text variant="secondary">Loading…</Text>
      </Screen>
    );
  }

  if (state === 'signed-out') {
    return (
      <Screen footer={<Button label="Sign in" onPress={() => router.push('/sign-in')} />}>
        <BackLink label="Back" />
        <Text variant="title" accessibilityRole="header">Household bar</Text>
        <Text variant="secondary">Sign in first. A shared bar needs an account so only your household can see it.</Text>
      </Screen>
    );
  }

  if (state === 'error') {
    return (
      <Screen>
        <BackLink label="Back" />
        <Text variant="title" accessibilityRole="header">Household bar</Text>
        <ErrorNote message="Could not load your household. Check your connection and try again." onRetry={() => void load()} />
      </Screen>
    );
  }

  if (state === 'none' || !hh) {
    const codeOk = normalizeCode(code).length === 10;
    return (
      <Screen>
        <BackLink label="Back" />
        <Text variant="title" accessibilityRole="header">Household bar</Text>
        <Text variant="secondary">
          One bar for the people you live with. Everyone sees the same bottles and levels, and anyone can update them. What you paid stays on your phone.
        </Text>

        <SectionTitle title="Got a code?" />
        <Field
          label="Household code"
          value={code}
          onChangeText={(t) => setCode(t.toUpperCase())}
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder="ABCDE-23456"
          maxLength={11}
          hint={bottles === 1 ? 'Your bottle joins the shared bar too.' : bottles ? `Your ${plural(bottles, 'bottle')} join the shared bar too.` : undefined}
          onSubmitEditing={join}
          shakeKey={shake}
        />
        <Button label="Join" onPress={join} loading={busy === 'join'} disabled={!codeOk || !!busy} kind={codeOk ? 'primary' : 'secondary'} />

        <SectionTitle title="Or start one" />
        <Button
          kind={codeOk ? 'secondary' : 'primary'}
          label="Start a household bar"
          onPress={start}
          loading={busy === 'start'}
          disabled={!!busy}
          accessibilityHint="Shares your bar and gives you a code for the people you live with"
        />
        {noteBox}
      </Screen>
    );
  }

  return (
    <Screen>
      <BackLink label="Back" />
      <Text variant="title" accessibilityRole="header">Household bar</Text>
      <Field label="Name" value={name} onChangeText={setName} onBlur={saveName} onSubmitEditing={saveName} returnKeyType="done" maxLength={40} />

      <SectionTitle title="Who's in it" />
      <Group>
        {hh.members.map((m, i) => (
          <InfoRow key={m.userId} label={m.isMe ? `${m.name || 'You'} (you)` : m.name} last={i === hh.members.length - 1} />
        ))}
      </Group>

      <SectionTitle title="Add someone" />
      <Card>
        <Text variant="caption">Household code</Text>
        <Text variant="title" selectable accessibilityLabel={`Code ${prettyCode(hh.joinCode).split('').join(' ')}`} style={styles.code}>
          {prettyCode(hh.joinCode)}
        </Text>
        <Text variant="secondary">Send it to someone you live with. Anyone with the code can join, so share it only with them.</Text>
        <View style={styles.row}>
          <Button small label="Send invite" icon="share" onPress={shareInvite} />
          <Button small kind="secondary" label="Copy code" onPress={copyCode} />
        </View>
        <Button small kind="ghost" label="Make a new code" onPress={newCode} />
      </Card>

      <Button kind="secondary" label="Sync now" onPress={syncNow} loading={busy === 'sync'} />
      <Button kind="ghost" small icon="trash" label="Leave the household bar" onPress={leave} />
    </Screen>
  );
}

const styles = StyleSheet.create({ code: { letterSpacing: 2, marginVertical: 4 }, row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' } });
