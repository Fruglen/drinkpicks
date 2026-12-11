import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Chip } from '@/design/components/Chip';
import { Field } from '@/design/components/Field';
import { DrinkLine } from '@/design/components/PartyBits';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { dayOnly } from '@/features/stores/StoreOffers';
import { track } from '@/lib/analytics';
import { SHOW_STORE_QUOTES } from '@/lib/flags';
import { plural } from '@/lib/format';
import { kindLabel } from '@/lib/party-kinds';
import { readyDays, sendOffer, storePartyLists, withdrawOffer, type StorePartyList } from '@/lib/stores';

/** A store looks at one party's drink list and sends (or changes, or takes back) its offer. */
export default function StoreParty() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [list, setList] = useState<StorePartyList | null | undefined>(undefined);
  const [note, setNote] = useState('');
  const [ready, setReady] = useState<string | null>(null);
  const [total, setTotal] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const l = (await storePartyLists()).find((x) => x.id === id) ?? null;
      setList(l);
      if (l?.my_offer) {
        setNote(l.my_offer.note);
        setReady(l.my_offer.ready_by);
        setTotal(l.my_offer.quote_total != null ? String(l.my_offer.quote_total) : '');
      }
    } catch {
      setList(null);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (list === undefined) {
    return (
      <Screen>
        <BackLink label="Party lists" />
        <ActivityIndicator color={colors.brass} />
      </Screen>
    );
  }
  if (list === null) {
    return (
      <Screen>
        <BackLink label="Party lists" />
        <Text variant="secondary">This list is not open to stores anymore.</Text>
      </Screen>
    );
  }

  const open = list.my_offer?.status === 'open';

  async function send() {
    if (!note.trim()) return toast('Write a short note, like what you have in stock and when it can be ready.', 'warn');
    const n = total.trim() ? Number(total.replace(/[$,]/g, '')) : null;
    if (n != null && (!Number.isFinite(n) || n < 0)) return toast('Check the total.', 'warn');
    setBusy(true);
    try {
      await sendOffer(list!.id, note, ready, SHOW_STORE_QUOTES ? n : null);
      track('store_offer_sent', { kind: list!.kind });
      toast(open ? 'Offer updated' : 'Offer sent. The host and guests can message you.');
      await load();
    } catch {
      toast('Could not send. Try again.', 'warn');
    } finally {
      setBusy(false);
    }
  }

  async function takeBack() {
    setBusy(true);
    try {
      await withdrawOffer(list!.id);
      toast('Offer taken back');
      await load();
    } catch {
      toast('Could not take it back. Try again.', 'warn');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen footer={<Button label={open ? 'Update my offer' : 'Send my offer'} onPress={send} loading={busy} />}>
      <BackLink label="Party lists" />
      <Text variant="title" accessibilityRole="header">{list.list_title ?? kindLabel(list.kind, list.kind_label)}</Text>
      <Text variant="secondary">
        {[kindLabel(list.kind, list.kind_label), list.party_day ? dayOnly(list.party_day) : null, list.guest_count ? plural(list.guest_count, 'guest') : null, list.city].filter(Boolean).join(' · ')}
      </Text>
      {list.bringing ? <Text variant="caption">{plural(list.bringing, 'guest')} bringing drinks</Text> : null}
      <View style={styles.list}>
        {list.items.map((it) => (
          <DrinkLine key={it.name} name={it.name} category={it.category} note={[plural(it.qty, it.unit || 'bottle'), it.covered ? 'Host has it' : null].filter(Boolean).join(' · ')} />
        ))}
      </View>
      <Card>
        <Text variant="h3">Your offer</Text>
        <Field label="Note" value={note} onChangeText={setNote} maxLength={500} multiline placeholder="All in stock. We can have it bagged at the counter." hint="No prices per drink and no payment links. Customers buy at your store." />
        <Text variant="label">Ready by (optional)</Text>
        <View style={styles.days}>
          <Chip label="Any day" selected={!ready} onPress={() => setReady(null)} />
          {readyDays(list.party_day).map((d) => (
            <Chip key={d} label={dayOnly(d)} selected={ready === d} onPress={() => setReady(d)} />
          ))}
        </View>
        {SHOW_STORE_QUOTES ? <Field label="Total for the list (optional)" value={total} onChangeText={setTotal} keyboardType="decimal-pad" maxLength={10} placeholder="89.50" /> : null}
      </Card>
      {open ? <Button small kind="ghost" label="Take back my offer" onPress={takeBack} disabled={busy} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10 },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
