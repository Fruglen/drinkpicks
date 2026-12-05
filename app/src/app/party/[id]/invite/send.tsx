import * as Clipboard from 'expo-clipboard';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useCallback, useRef, useState, type ComponentRef } from 'react';
import { Alert, Linking, Share, StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { captureRef } from 'react-native-view-shot';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Icon, type IconName } from '@/design/components/Icon';
import { InviteCover } from '@/design/components/InviteCover';
import { Field } from '@/design/components/Field';
import { Glass } from '@/design/components/Glass';
import { DateBlock } from '@/design/components/PartyBits';
import { Press } from '@/design/components/Press';
import { Group } from '@/design/components/Rows';
import { BackLink, Screen } from '@/design/components/Screen';
import { Sheet } from '@/design/components/Sheet';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { ToggleRow } from '@/design/components/Toggle';
import { colors } from '@/design/tokens';
import { successHaptic, tapHaptic, warnHaptic } from '@/lib/feel';
import { dayDate, time, weekday } from '@/lib/format';
import { addGuest, coverUrl, getInvite, inviteEmail, inviteLine, inviteLink, inviteMessage, personalLink, publishInvite, rotateInviteLink, saveHostPushToken, setLinkEnabled, type Invite } from '@/lib/invites';
import { offerPush } from '@/lib/push';
import { useNow } from '@/lib/useNow';
import { useStore } from '@/state/store';

type Way = { id: 'messages' | 'copy' | 'qr' | 'email' | 'name' | 'more'; label: string; icon: IconName };
const WAYS: Way[] = [
  { id: 'messages', label: 'Messages', icon: 'share' },
  { id: 'copy', label: 'Copy link', icon: 'copy' },
  { id: 'qr', label: 'QR code', icon: 'frame' },
  { id: 'email', label: 'Email', icon: 'edit' },
  { id: 'name', label: 'By name', icon: 'person' },
  { id: 'more', label: 'More', icon: 'share' },
];

/** "Preview and send": what guests will see, then one link by Messages, copy, QR code or the share sheet. */
export default function SendInvite() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const now = useNow();
  const party = useStore((s) => s.parties.find((p) => p.id === id));
  const profile = useStore((s) => s.profile);
  const [invite, setInvite] = useState<Invite | null>(null);
  const [failed, setFailed] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [qr, setQr] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [coverUri, setCoverUri] = useState<string | null>(null);
  const [byName, setByName] = useState(false);
  const [guestName, setGuestName] = useState('');
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const card = useRef<ComponentRef<typeof View>>(null);
  const askedPush = useRef(false);

  const load = useCallback(async () => {
    try {
      const inv = await getInvite(id);
      setInvite(inv);
      if (inv?.draft.cover === 'upload') setCoverUri(await coverUrl(inv.draft.coverPath).catch(() => null));
    } catch {
      setFailed(true);
    }
  }, [id]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  const retry = () => {
    setFailed(false);
    load();
  };

  if (!party || !invite) {
    return (
      <Screen>
        <BackLink label="Edit" />
        <Text variant="secondary">{failed ? 'Could not load the invite. Check your connection.' : 'Loading your invite…'}</Text>
        {failed ? <Button kind="secondary" label="Try again" onPress={retry} /> : null}
      </Screen>
    );
  }

  const d = invite.draft;
  const link = inviteLink(invite.token);
  const host = profile?.name?.trim() || 'Your host';

  /** The first send makes a draft live, so guests can open it. */
  async function goLive() {
    if (invite!.status !== 'draft') return;
    await publishInvite(invite!.id);
    setInvite({ ...invite!, status: 'active' });
  }

  // After the first send (when the host comes back from Messages or Mail), offer to tell them when guests answer.
  function offerHostAlerts() {
    if (askedPush.current || !invite) return;
    askedPush.current = true;
    const id = invite.id;
    offerPush('Know when guests answer?', "We'll tell you when someone answers, claims a bottle, suggests a drink or asks to come.")
      .then((token) => (token ? saveHostPushToken(id, token) : undefined))
      .catch(() => {});
  }

  async function send(way: Way['id']) {
    tapHaptic();
    const message = inviteMessage(d, link);
    try {
      if (way === 'name') {
        setSheet(false);
        setByName(true);
        return;
      }
      await goLive();
      if (way === 'email') {
        const m = inviteEmail(d, link, host === 'Your host' ? '' : host);
        await Linking.openURL(`mailto:?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body)}`);
        setSent('Opened Mail');
      } else if (way === 'messages') {
        await Linking.openURL(`sms:&body=${encodeURIComponent(message)}`);
        setSent('Opened Messages');
      } else if (way === 'copy') {
        await Clipboard.setStringAsync(link);
        setSent('Link copied');
        toast('Link copied');
      } else if (way === 'qr') {
        setSheet(false);
        setQr(true);
        return;
      } else {
        // The line as text and the link as a url: Messages shows one line and the invite card, not the link twice.
        const r = await Share.share({ message: inviteLine(d), url: link });
        if (r.action !== Share.sharedAction) return;
        setSent('Shared');
      }
      successHaptic();
      setSheet(false);
      offerHostAlerts();
    } catch {
      warnHaptic();
      toast('Could not open that. Try Copy link.', 'warn');
    }
  }

  /** Invite by name: the guest gets a personal link, and shows on Who's coming as Invited. */
  async function inviteByName() {
    if (!guestName.trim()) return;
    setAdding(true);
    try {
      await goLive();
      const code = await addGuest(invite!.id, guestName, 'invited');
      const own = personalLink(invite!.token, code);
      await Linking.openURL(`sms:&body=${encodeURIComponent(`Hi ${guestName.trim().split(/\s+/)[0]}! ${inviteMessage(d, own)}`)}`);
      successHaptic();
      setGuestName('');
      setByName(false);
      setSent(`Invited ${guestName.trim()}`);
      offerHostAlerts();
    } catch (e) {
      warnHaptic();
      toast(e instanceof Error ? e.message : 'Could not add them. Try again.', 'warn');
    } finally {
      setAdding(false);
    }
  }

  /** The invite card as a picture, to save or post anywhere. */
  async function saveImage() {
    setSaving(true);
    try {
      const uri = await captureRef(card, { format: 'png', quality: 1 });
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Save the invite', UTI: 'public.png' });
      else toast('Sharing is not available on this phone.', 'warn');
    } catch {
      toast('Could not make the picture. Try again.', 'warn');
    } finally {
      setSaving(false);
    }
  }

  async function toggleLink(on: boolean) {
    try {
      await setLinkEnabled(invite!.id, on);
      setInvite({ ...invite!, linkEnabled: on });
      toast(on ? 'Link is on' : 'Link is off. Guests see that the invite is closed.');
    } catch {
      toast('Could not change the link. Try again.', 'warn');
    }
  }

  function newLink() {
    Alert.alert(
      'Make a new link?',
      'The old link stops working right away. Guests who already answered stay on your list. Send the new link to anyone who still needs it.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Make new link',
          style: 'destructive',
          onPress: async () => {
            try {
              const token = await rotateInviteLink(invite!.id);
              setInvite({ ...invite!, token, linkEnabled: true });
              successHaptic();
              toast('New link made. The old one no longer works.');
            } catch {
              warnHaptic();
              toast('Could not make a new link. Try again.', 'warn');
            }
          },
        },
      ],
    );
  }

  const linkOver = Date.parse(invite.linkEndsAt) < now;

  return (
    <Screen
      footer={
        sent ? (
          <Button label="See who's coming" onPress={() => router.replace({ pathname: '/party/[id]/invite/guests', params: { id: party.id } })} />
        ) : (
          <Glass interactive radius={26}>
            <Button label={invite.status === 'draft' ? 'Send invite' : 'Send to more people'} icon="share" onPress={() => setSheet(true)} disabled={!invite.linkEnabled || invite.status === 'canceled'} />
          </Glass>
        )
      }
    >
      <BackLink label="Edit" />
      <Text variant="title" accessibilityRole="header">
        Preview and send
      </Text>
      <Text variant="secondary">This is what your guests see.</Text>

      <View ref={card} collapsable={false}>
        <InviteCover
          cover={d.cover === 'upload' && !coverUri ? 'classic' : d.cover}
          photoUri={coverUri}
          value={d.coverValue}
          canceled={invite.status === 'canceled'}
          title={d.title}
          startsAt={d.startsAt}
          place={[d.placeLabel, d.placeName].filter((x) => x.trim()).join(' · ')}
          overline={`${host} invited you`}
          height={320}
        />
      </View>
      {invite.status === 'draft' ? <Text variant="caption">Draft. Guests can open it once you send it.</Text> : null}
      <Card>
        <View style={styles.when}>
          <DateBlock iso={d.startsAt} />
          <View style={{ flex: 1 }}>
            <Text variant="h3">
              {weekday(d.startsAt)}, {time(d.startsAt)}
            </Text>
            <Text variant="caption">{d.placeName}{d.address ? ' · address after they answer' : ''}</Text>
          </View>
        </View>
        {d.description ? <Text variant="body">{d.description}</Text> : null}
      </Card>
      <View style={styles.answers} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {['Going', 'Maybe', 'Not going'].map((a, i) => (
          <View key={a} style={[styles.answer, i === 0 && styles.answerOn]}>
            <Text variant="h3" style={{ color: colors.cream }}>
              {a}
            </Text>
          </View>
        ))}
      </View>

      {sent ? (
        <Card tinted>
          <Text variant="h3">{sent}</Text>
          <Text variant="secondary">Send it to more people any time. It&apos;s the same link for everyone.</Text>
          <Button small kind="secondary" label="Send again" onPress={() => setSheet(true)} />
        </Card>
      ) : null}

      <Button small kind="ghost" icon="download" label="Save as image" onPress={saveImage} loading={saving} />

      <Group>
        <ToggleRow
          label="Link is on"
          hint={linkOver ? 'This link has expired. Make a new one to share again.' : `Only people with the link can open it. Works until ${dayDate(invite.linkEndsAt)}.`}
          value={invite.linkEnabled}
          onChange={toggleLink}
          last
        />
      </Group>
      <Button small kind="ghost" icon="refresh" label="Make a new link" onPress={newLink} accessibilityHint="The old link stops working" />

      <Sheet visible={sheet} onClose={() => setSheet(false)} title="Send your invite">
        <Text variant="secondary">Guests open it in their browser. No app needed to answer.</Text>
        <Glass style={styles.ways}>
          {WAYS.map((w, i) => (
            <Press key={w.id} onPress={() => send(w.id)} accessibilityRole="button" accessibilityLabel={w.label} style={styles.way}>
              <View style={[styles.wayIcon, i === 0 && { backgroundColor: colors.burgundy }]}>
                <Icon name={w.icon} size={22} color={i === 0 ? colors.cream : colors.brass} />
              </View>
              <Text variant="caption" style={{ color: colors.cream }}>
                {w.label}
              </Text>
            </Press>
          ))}
        </Glass>
      </Sheet>

      <Sheet visible={byName} onClose={() => setByName(false)} title="Invite by name">
        <Text variant="secondary">They get their own link, and show on Who&apos;s coming right away.</Text>
        <Field label="Their name" value={guestName} onChangeText={setGuestName} maxLength={60} autoCapitalize="words" autoFocus returnKeyType="send" onSubmitEditing={inviteByName} />
        <Button label="Add and open Messages" onPress={inviteByName} loading={adding} disabled={!guestName.trim()} />
      </Sheet>

      <Sheet visible={qr} onClose={() => setQr(false)} title="Scan to open the invite">
        <View style={styles.qr} accessible accessibilityLabel={`QR code for the invite link`}>
          <QRCode value={link} size={240} color={colors.ink} backgroundColor={colors.cream} quietZone={16} />
        </View>
        <Text variant="caption" style={{ textAlign: 'center' }}>
          Guests point their camera at it.
        </Text>
        <Button kind="secondary" label="Done" onPress={() => { setQr(false); setSent('QR code shown'); }} />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  when: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  answers: { flexDirection: 'row', gap: 8 },
  answer: { flex: 1, minHeight: 48, borderRadius: 24, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  answerOn: { backgroundColor: colors.burgundy, borderColor: colors.burgundy },
  ways: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-around', rowGap: 16, paddingVertical: 16, paddingHorizontal: 8 },
  way: { alignItems: 'center', gap: 6, width: '30%', minHeight: 44 },
  wayIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center' },
  qr: { alignItems: 'center', paddingVertical: 8 },
});
