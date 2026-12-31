import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import * as repo from '@/data/repos';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Field } from '@/design/components/Field';
import { DrinkLine } from '@/design/components/PartyBits';
import { Press } from '@/design/components/Press';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { fonts } from '@/design/typography';
import { SafetySheet } from '@/features/safety/SafetySheet';
import { track } from '@/lib/analytics';
import {
  askToJoin,
  blockUser,
  bringDrink,
  cancelJoin,
  getPublicParty,
  joinProblem,
  NeedsAccount,
  openToBring,
  type PublicParty,
  type PublicPartyItem,
} from '@/lib/community';
import { selectHaptic } from '@/lib/feel';
import { dayDate, plural, time } from '@/lib/format';
import { NO_SALE_LINE } from '@/lib/links';
import { kindLabel } from '@/lib/party-kinds';
import { offerPush } from '@/lib/push';
import { savePushDevice } from '@/lib/push-device';
import { useStore } from '@/state/store';

/**
 * A public party from Crowd lists. The drink list is public; the party is not.
 * Guests ask to come and say which drinks they will bring. The host accepts or declines,
 * and only accepted guests see the date and place (Glen, December 10).
 */
export default function PublicPartyScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const profile = useStore((s) => s.profile);
  const mutate = useStore((s) => s.mutate);
  const [party, setParty] = useState<PublicParty | null | undefined>(undefined);
  const [error, setError] = useState<'offline' | 'account' | null>(null);
  const [name, setName] = useState(profile?.name ?? '');
  const [busy, setBusy] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setParty(await getPublicParty(String(id)));
    } catch (e) {
      setError(e instanceof NeedsAccount ? 'account' : 'offline');
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function saveName() {
    const n = name.trim();
    if (n && n !== profile?.name) await mutate((db) => repo.updateProfile(db, { name: n }));
  }

  async function ask() {
    if (!name.trim()) return toast('Add your name first, so the host knows who is asking.', 'warn');
    setBusy('ask');
    try {
      await saveName();
      await askToJoin(String(id), name);
      track('party_join_asked', {});
      toast('Asked. The host decides who comes.');
      await load();
      void offerPush('Know when the host answers?', "We'll tell you when the host accepts you.").then(savePushDevice);
    } catch (e) {
      toast(joinProblem(e), 'warn');
    } finally {
      setBusy(null);
    }
  }

  async function takeBack() {
    setBusy('ask');
    try {
      await cancelJoin(String(id));
      toast('Request taken back');
      await load();
    } catch (e) {
      toast(joinProblem(e), 'warn');
    } finally {
      setBusy(null);
    }
  }

  async function bring(it: PublicPartyItem, n: number) {
    if (!name.trim()) return toast('Add your name first, so the host knows who is bringing it.', 'warn');
    selectHaptic();
    setBusy(it.name);
    try {
      await saveName();
      const now = await bringDrink(String(id), it.name, name, n);
      if (n > it.mine) track('drink_claimed', { where: 'public_party' });
      if (n > 0 && now < n) toast(`Only ${now} still needed, so you bring ${now}.`);
      await load();
    } catch (e) {
      toast(joinProblem(e), 'warn');
    } finally {
      setBusy(null);
    }
  }

  if (error === 'account') {
    return (
      <Screen footer={<Button label="Sign in or create an account" onPress={() => router.push('/sign-in')} />}>
        <BackLink label="Back" />
        <Text variant="title" accessibilityRole="header">Sign in to join</Text>
        <Text variant="secondary">Sign in to ask to come to a party and say which drink you will bring.</Text>
      </Screen>
    );
  }

  if (party === null) {
    return (
      <Screen>
        <BackLink label="Back" />
        <Text variant="title" accessibilityRole="header">This party is not shared anymore</Text>
        <Text variant="secondary">The host may have stopped sharing it.</Text>
      </Screen>
    );
  }

  if (party === undefined) {
    return (
      <Screen>
        <BackLink label="Back" />
        {error ? (
          <>
            <Text variant="secondary">Could not load the party. Check your connection.</Text>
            <Button small kind="secondary" label="Try again" onPress={load} />
          </>
        ) : (
          <ActivityIndicator color={colors.brass} />
        )}
      </Screen>
    );
  }

  const status = party.my_request;
  const canBring = party.upcoming && !party.is_mine && status !== 'declined';
  const sub = [kindLabel(party.kind, party.kind_label), party.city, party.guest_count ? plural(party.guest_count, 'guest') : null, party.host_name ? `Hosted by ${party.host_name}` : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <Screen>
      <BackLink label="Back" />
      <View style={styles.head}>
        <Text variant="title" accessibilityRole="header">{party.title}</Text>
        <Text variant="secondary">{sub}</Text>
      </View>

      <StatusCard party={party} busy={busy === 'ask'} onAsk={ask} onTakeBack={takeBack} />

      {canBring && !profile?.name ? (
        <Field label="Your name" value={name} onChangeText={setName} maxLength={60} placeholder="First name" hint="The host sees your name and what you bring." />
      ) : null}

      <Text variant="h3">Drinks for the party</Text>
      {canBring ? <Text variant="secondary">Tap Bring on a drink you can bring. That also asks the host to let you come.</Text> : null}
      <View style={styles.list}>
        {party.items.map((it) => {
          const open = openToBring(it);
          const note = [
            plural(it.qty, it.unit || 'bottle'),
            it.covered ? 'Host has it' : it.mine ? `You bring ${it.mine}` : it.claimed >= it.qty ? 'All taken' : it.claimed ? `${it.claimed} taken` : null,
          ]
            .filter(Boolean)
            .join(' · ');
          return (
            <DrinkLine
              key={it.name}
              name={it.name}
              note={note}
              noteColor={it.mine ? colors.brass : undefined}
              category={it.category}
              right={
                !canBring || it.covered ? null : it.mine ? (
                  <View style={styles.stepper}>
                    <Press onPress={() => bring(it, it.mine - 1)} disabled={busy === it.name} accessibilityLabel={`Bring one less ${it.name}`} hitSlop={6} style={styles.step}>
                      <Text style={styles.stepText}>−</Text>
                    </Press>
                    <Text style={styles.count} accessibilityLabel={`You bring ${it.mine}`}>{it.mine}</Text>
                    <Press onPress={() => bring(it, it.mine + 1)} disabled={busy === it.name || it.mine >= open} accessibilityLabel={`Bring one more ${it.name}`} hitSlop={6} style={styles.step}>
                      <Text style={styles.stepText}>+</Text>
                    </Press>
                  </View>
                ) : open > 0 ? (
                  <Button small kind="secondary" label="Bring" onPress={() => bring(it, 1)} loading={busy === it.name} accessibilityLabel={`I will bring ${it.name}`} />
                ) : null
              }
            />
          );
        })}
      </View>


      {!party.is_mine ? <Button small kind="ghost" label="Report this party" onPress={() => setMenu(true)} /> : null}
      <Text variant="caption" style={{ color: colors.dust }}>{NO_SALE_LINE} Please drink responsibly and plan your ride home.</Text>

      <SafetySheet
        visible={menu}
        onClose={() => setMenu(false)}
        what={party.title}
        reportTarget={{ kind: 'list', id: party.id }}
        blockLabel={party.host_name ? `Block ${party.host_name}` : 'Block this host'}
        onBlock={async () => {
          await blockUser(party.host);
          await mutate((db) => repo.hide(db, 'user', party.host, party.host_name || 'A host', true));
          router.back();
        }}
      />
    </Screen>
  );
}

function StatusCard({ party, busy, onAsk, onTakeBack }: { party: PublicParty; busy: boolean; onAsk: () => void; onTakeBack: () => void }) {
  if (party.is_mine) {
    return (
      <Card tinted>
        <Text variant="body">This is your party. People who ask to come show on its Share link page.</Text>
      </Card>
    );
  }
  if (!party.upcoming) {
    return (
      <Card>
        <Text variant="body">This party is over.</Text>
      </Card>
    );
  }
  switch (party.my_request) {
    case 'accepted':
      return (
        <Card tinted>
          <Text variant="h3">You are in</Text>
          {party.party_date ? <Text variant="body">{dayDate(party.party_date)} at {time(party.party_date)}</Text> : null}
          <Text variant="body">{party.place ? party.place : 'The host has not added the place yet.'}</Text>
        </Card>
      );
    case 'pending':
      return (
        <Card>
          <Text variant="h3">You asked to come</Text>
          <Text variant="secondary">The host decides. Once they accept you, the date and place show here.</Text>
          <Button small kind="ghost" label="Take back my request" onPress={onTakeBack} loading={busy} />
        </Card>
      );
    case 'declined':
      return (
        <Card>
          <Text variant="body">The host did not accept your request this time.</Text>
        </Card>
      );
    default:
      return (
        <Card>
          <Text variant="secondary">The host chooses who comes. The date and place show only to people they accept.</Text>
          <Button small label="Ask to come" onPress={onAsk} loading={busy} />
        </Card>
      );
  }
}

const styles = StyleSheet.create({
  head: { gap: 6 },
  list: { gap: 10 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  step: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontFamily: fonts.bold, fontSize: 18, color: colors.brass },
  count: { fontFamily: fonts.bold, fontSize: 16, color: colors.champagne, minWidth: 20, textAlign: 'center' },
});
