import * as Clipboard from 'expo-clipboard';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Share, StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Icon, type IconName } from '@/design/components/Icon';
import { InviteCover } from '@/design/components/InviteCover';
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
import { time, weekday } from '@/lib/format';
import { coverUrl, getInvite, inviteLine, inviteLink, inviteMessage, setLinkEnabled, type Invite } from '@/lib/invites';
import { useStore } from '@/state/store';

type Way = { id: 'messages' | 'copy' | 'qr' | 'more'; label: string; icon: IconName };
const WAYS: Way[] = [
  { id: 'messages', label: 'Messages', icon: 'share' },
  { id: 'copy', label: 'Copy link', icon: 'copy' },
  { id: 'qr', label: 'QR code', icon: 'frame' },
  { id: 'more', label: 'More', icon: 'share' },
];

/** "Preview and send": what guests will see, then one link by Messages, copy, QR code or the share sheet. */
export default function SendInvite() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const party = useStore((s) => s.parties.find((p) => p.id === id));
  const profile = useStore((s) => s.profile);
  const [invite, setInvite] = useState<Invite | null>(null);
  const [failed, setFailed] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [qr, setQr] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [coverUri, setCoverUri] = useState<string | null>(null);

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

  async function send(way: Way['id']) {
    tapHaptic();
    const message = inviteMessage(d, link);
    try {
      if (way === 'messages') {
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
    } catch {
      warnHaptic();
      toast('Could not open that. Try Copy link.', 'warn');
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

  return (
    <Screen
      footer={
        sent ? (
          <Button label="See who's coming" onPress={() => router.replace({ pathname: '/party/[id]/invite/guests', params: { id: party.id } })} />
        ) : (
          <Button label="Send invite" icon="share" onPress={() => setSheet(true)} disabled={!invite.linkEnabled} />
        )
      }
    >
      <BackLink label="Edit" />
      <Text variant="title" accessibilityRole="header">
        Preview and send
      </Text>
      <Text variant="secondary">This is what your guests see.</Text>

      <InviteCover cover={d.cover === 'upload' && !coverUri ? 'classic' : d.cover} photoUri={coverUri} title={d.title} startsAt={d.startsAt} place={d.placeName} overline={`${host} invited you`} height={320} />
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
        {['Going', 'Maybe', "Can't go"].map((a, i) => (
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

      <Group>
        <ToggleRow label="Link is on" hint="Only people with the link can open it. Turn it off any time." value={invite.linkEnabled} onChange={toggleLink} last />
      </Group>

      <Sheet visible={sheet} onClose={() => setSheet(false)} title="Send your invite">
        <Text variant="secondary">Guests open it in their browser. No app needed.</Text>
        <View style={styles.ways}>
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
        </View>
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
  ways: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8 },
  way: { alignItems: 'center', gap: 6, minWidth: 64, minHeight: 44 },
  wayIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center' },
  qr: { alignItems: 'center', paddingVertical: 8 },
});
