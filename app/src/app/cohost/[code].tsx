import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Field } from '@/design/components/Field';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { isSignedIn } from '@/lib/community';
import { successHaptic, warnHaptic } from '@/lib/feel';
import { dayDate, time } from '@/lib/format';
import { claimCohost, cohostUpdate, getInviteById, headCount, inviteLink, inviteMessage, listAnswers, type Invite, type Rsvp } from '@/lib/invites';

/**
 * A cohost link (drinkpicks://cohost/{code}) opened by the guest the host picked.
 * Cohosts edit the details, invite people and see who's coming. They can't delete the invite,
 * add cohosts, or change the album or playlist.
 */
export default function Cohost() {
  const { code = '' } = useLocalSearchParams<{ code: string }>();
  const [invite, setInvite] = useState<Invite | null>(null);
  const [answers, setAnswers] = useState<Rsvp[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [title, setTitle] = useState('');
  const [place, setPlace] = useState('');
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      if (!(await isSignedIn().catch(() => false))) {
        setNeedsSignIn(true);
        return;
      }
      try {
        const id = await claimCohost(code);
        const inv = await getInviteById(id);
        if (!inv) throw new Error('This invite is gone.');
        setInvite(inv);
        setTitle(inv.draft.title);
        setPlace(inv.draft.placeName);
        setAddress(inv.draft.address);
        setDescription(inv.draft.description);
        setAnswers(await listAnswers(inv.id).catch(() => []));
      } catch (e) {
        setProblem(e instanceof Error ? e.message : 'This cohost link did not work.');
      }
    })();
  }, [code]);

  if (needsSignIn) {
    return (
      <Screen>
        <BackLink label="Back" />
        <Text variant="title" accessibilityRole="header">Cohost this party</Text>
        <Text variant="secondary">Sign in first, so the host knows it&apos;s you. Then tap the cohost link again.</Text>
        <Button label="Sign in" onPress={() => router.push('/sign-in')} />
      </Screen>
    );
  }
  if (!invite) {
    return (
      <Screen>
        <BackLink label="Back" />
        <Text variant="secondary">{problem ?? 'Opening the invite…'}</Text>
      </Screen>
    );
  }

  const inv = invite;
  const link = inviteLink(inv.token);

  async function save() {
    setSaving(true);
    try {
      const d = { ...inv.draft, title: title.trim() || inv.draft.title, placeName: place.trim() || inv.draft.placeName, address, description };
      await cohostUpdate(inv.id, d);
      setInvite({ ...inv, draft: d });
      successHaptic();
      toast('Saved. Guests see it now.');
    } catch {
      warnHaptic();
      toast('Could not save. Try again.', 'warn');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen footer={<Button label="Save changes" onPress={save} loading={saving} />}>
      <BackLink label="Back" />
      <Text variant="overline">You&apos;re a cohost</Text>
      <Text variant="title" accessibilityRole="header">{inv.draft.title}</Text>
      <Text variant="secondary">{`${dayDate(inv.draft.startsAt)} · ${time(inv.draft.startsAt)} · ${headCount(answers, 'going')} going`}</Text>
      <Card>
        <Text variant="h3">Invite people</Text>
        <View style={styles.row}>
          <Button small label="Messages" onPress={() => Linking.openURL(`sms:&body=${encodeURIComponent(inviteMessage(inv.draft, link))}`)} />
          <Button small kind="secondary" label="Copy link" onPress={() => Clipboard.setStringAsync(link).then(() => toast('Link copied'))} />
        </View>
      </Card>
      <Field label="Invite name" value={title} onChangeText={setTitle} maxLength={80} />
      <Field label="Area" value={place} onChangeText={setPlace} maxLength={80} />
      <Field label="Address" value={address} onChangeText={setAddress} maxLength={200} hint="Only shows to guests who said Going or Maybe." />
      <Field label="Description" value={description} onChangeText={setDescription} maxLength={600} multiline style={{ minHeight: 88, textAlignVertical: 'top' }} />
      <Text variant="caption">The host keeps the album, playlist and cohosts. Only the host can delete the invite.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' } });
