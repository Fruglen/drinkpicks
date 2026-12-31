import { PromoError } from '@/lib/no-promo';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import * as repo from '@/data/repos';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Field } from '@/design/components/Field';
import { Group } from '@/design/components/Rows';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { ToggleRow } from '@/design/components/Toggle';
import { colors } from '@/design/tokens';
import { offerPush } from '@/lib/push';
import { savePushDevice } from '@/lib/push-device';
import { JoinRequests } from '@/features/party/JoinRequests';
import { track } from '@/lib/analytics';
import { getSharedParty, isSignedIn, recordPlanned, shareParty, stopSharing, type SharedParty } from '@/lib/community';
import { partyLink, TERMS_URL } from '@/lib/links';
import { kindLabel } from '@/lib/party-kinds';
import { useStore } from '@/state/store';

/** Host only: make a link guests open in Drinkpicks (view the list, vote; the web page only shows the
 *  party name and how to get the app), and optionally publish the list as a public crowd list others can copy. */
export default function ShareParty() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const party = useStore((s) => s.parties.find((p) => p.id === id));
  const profile = useStore((s) => s.profile);
  const mutate = useStore((s) => s.mutate);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [isPublic, setIsPublic] = useState(!!party?.publishedAt);
  const [listTitle, setListTitle] = useState(party ? `${kindLabel(party.kind, party.kindLabel)}` : '');
  const [city, setCity] = useState(profile?.city ?? '');
  const [agree, setAgree] = useState(!!profile?.termsAcceptedAt);
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState<SharedParty | null>(null);

  useEffect(() => {
    isSignedIn().then(setSignedIn);
  }, []);
  useEffect(() => {
  }, [id]);
  useEffect(() => {
    if (party?.shareToken) getSharedParty(party.shareToken).then(setLive).catch(() => {});
  }, [party?.shareToken]);

  if (!party || !party.isMine) {
    return (
      <Screen>
        <BackLink label="Party" />
        <Text variant="secondary">Only the host can share this party.</Text>
      </Screen>
    );
  }

  if (signedIn === false) {
    return (
      <Screen footer={<Button label="Sign in or create an account" onPress={() => router.push('/sign-in')} />}>
        <BackLink label={party.title} />
        <Text variant="title" accessibilityRole="header">Share a party link</Text>
        <Text variant="secondary">Guests open the link to see the drink list and vote in the free Drinkpicks app. To make a link, sign in first. Your bar stays private.</Text>
      </Screen>
    );
  }

  const link = party.shareToken ? partyLink(party.shareToken) : null;

  async function publish() {
    if (!agree) return;
    setBusy(true);
    try {
      const items = await repo.listItems(useStore.getState().db!, party!.id);
      const r = await shareParty(party!, items, { hostName: profile?.name ?? '', city: city || null, isPublic, listTitle: listTitle || null });
      await mutate(async (db) => {
        await repo.updateParty(db, party!.id, { shareToken: r.token, remoteId: r.id, publishedAt: isPublic ? new Date().toISOString() : null });
        await repo.updateProfile(db, { termsAcceptedAt: profile?.termsAcceptedAt ?? new Date().toISOString(), city: city.trim() || null });
      });
      track(isPublic ? 'crowd_list_published' : 'party_link_shared', { kind: party!.kind });
      void recordPlanned(items.map((i) => i.name), party!.kind, party!.crowd, city || null, party!.guestCount);
      setLive(await getSharedParty(r.token));
      toast(link ? 'Link updated with the latest list' : 'Your party link is ready');
      if (isPublic) void offerPush('Know when people ask to come?', "We'll tell you when someone asks to come or offers a drink.").then(savePushDevice);
    } catch (e) {
      toast(e instanceof PromoError ? e.message : 'Could not share. Check your connection and try again.', 'warn');
    } finally {
      setBusy(false);
    }
  }

  async function unshare() {
    if (!party!.remoteId) return;
    setBusy(true);
    try {
      await stopSharing(party!.remoteId);
      await mutate((db) => repo.updateParty(db, party!.id, { shareToken: null, remoteId: null, publishedAt: null }));
      setLive(null);
      toast('The link no longer works');
    } catch {
      toast('Could not stop sharing. Try again.', 'warn');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen footer={<Button label={link ? 'Update the link' : 'Make the link'} onPress={publish} loading={busy} disabled={!agree || signedIn === null} />}>
      <BackLink label={party.title} />
      <Text variant="title" accessibilityRole="header">Share a party link</Text>
      <Text variant="secondary">Guests open the link and get the free Drinkpicks app to see the drink list and vote for drinks. Without the app they only see the party name. Guest names, your bar and your address are never on the link.</Text>

      {link ? (
        <Card tinted>
          <Text variant="h3">Your link</Text>
          <Text variant="secondary" selectable>{link}</Text>
          <View style={styles.row}>
            <Button small label="Send it" icon="share" onPress={() => Share.share({ message: `${party.title}: see the drink list and vote in Drinkpicks. ${link}` })} />
            <Button small kind="secondary" label="Open" onPress={() => WebBrowser.openBrowserAsync(link)} />
          </View>
        </Card>
      ) : null}

      {live?.items.length ? (
        <Card>
          <Text variant="h3">Votes so far</Text>
          {[...live.items].sort((a, b) => b.votes - a.votes).map((it) => (
            <Text key={it.id} variant="secondary">
              {it.name}: {it.votes} {it.votes === 1 ? 'vote' : 'votes'}{it.stars ? ` · ${it.stars}★` : ''}
            </Text>
          ))}
        </Card>
      ) : null}

      {party.publishedAt && party.remoteId ? <JoinRequests remoteId={party.remoteId} /> : null}

      <Group>
        <ToggleRow
          label="Also share as a public crowd list"
          value={isPublic}
          onChange={setIsPublic}
          hint="Other Drinkpicks users can see and copy the drink list, ask to come, and say which drink they will bring. You accept or decline each person. The date and place show only to people you accept. Shows your first name."
          last
        />
      </Group>
      {isPublic && !party.place ? <Text variant="caption">Add a place to the party, so people you accept know where to go.</Text> : null}
      {isPublic ? (
        <>
          {isPublic ? <Field label="List name" value={listTitle} onChangeText={setListTitle} maxLength={60} placeholder="Nigerian wedding" hint="Describe the party, not a person." /> : null}
          <Field label="City (optional)" value={city} onChangeText={setCity} maxLength={60} placeholder="Houston" hint="For trending drinks near you." />
        </>
      ) : null}

      {!profile?.termsAcceptedAt ? (
        <Group>
          <ToggleRow label="I agree to the Terms" value={agree} onChange={setAgree} hint="No abuse, hate, harassment, sexual content or anyone under 21. We remove content and accounts that break them." last />
        </Group>
      ) : null}
      {!profile?.termsAcceptedAt ? <Button small kind="ghost" label="Read the Terms" onPress={() => WebBrowser.openBrowserAsync(TERMS_URL)} /> : null}

      {link ? <Button kind="danger" small label="Stop sharing" onPress={unshare} disabled={busy} /> : null}
      <Text variant="caption" style={{ color: colors.dust }}>Drinkpicks does not sell drinks or alcohol, and nobody pays for drinks here.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: 10, marginTop: 6 } });
