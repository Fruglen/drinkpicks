import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import * as repo from '@/data/repos';
import type { PartyExtra, PayApp } from '@/data/types';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Chip } from '@/design/components/Chip';
import { EmptyShelf } from '@/design/components/Empty';
import { Field } from '@/design/components/Field';
import { Icon } from '@/design/components/Icon';
import { Press } from '@/design/components/Press';
import { SectionTitle } from '@/design/components/Rows';
import { BackLink, Screen } from '@/design/components/Screen';
import { Segmented } from '@/design/components/Segmented';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { successHaptic, tapHaptic } from '@/lib/feel';
import { money } from '@/lib/format';
import { CHIP_IN_NOTE, EXTRA_IDEAS, looksLikeAlcohol, PAY_APP_NAME, PAY_HANDLE_PREFIX, payUrl, rsvpCounts, shareOf } from '@/lib/party';
import { useQuery } from '@/state/useQuery';
import { useStore } from '@/state/store';
import { track } from '@/lib/analytics';

const APPS = ['venmo', 'cashapp', 'zelle'] as const;
const HANDLE_KEY = { venmo: 'venmoHandle', cashapp: 'cashappHandle', zelle: 'zelleHandle' } as const;
const HANDLE_LABEL = { venmo: 'Your Venmo username', cashapp: 'Your Cash App $cashtag', zelle: 'Your Zelle email or phone' } as const;
const HANDLE_HINT = { venmo: '@your-name', cashapp: '$yourname', zelle: 'you@email.com' } as const;

export default function Extras() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { parties, profile, mutate } = useStore();
  const party = parties.find((p) => p.id === id);
  const me = profile?.name || 'You';
  const data = useQuery(async (db) => ({ extras: await repo.listExtras(db, id), guests: await repo.listGuests(db, id) }), [id]);
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('');
  const [app, setApp] = useState<PayApp>(profile?.venmoHandle ? 'venmo' : profile?.cashappHandle ? 'cashapp' : profile?.zelleHandle ? 'zelle' : 'venmo');
  const [handle, setHandle] = useState(profile?.[HANDLE_KEY[app]] ?? '');

  if (!party) {
    return (
      <Screen>
        <BackLink label="Parties" />
        <EmptyShelf icon="calendar" title="This party isn't here" action="Back to Parties" onAction={() => router.replace('/parties')} />
      </Screen>
    );
  }

  const host = party.isMine;
  const extras = data?.extras ?? [];
  const going = Math.max(rsvpCounts(data?.guests ?? []).going + (host ? 1 : 0), party.guestCount || 1);
  const amt = Number(amount.replace(/[^0-9.]/g, ''));
  const alcohol = looksLikeAlcohol(label);
  const canAdd = !!label.trim() && amt > 0 && amt <= 5000 && !!handle.trim() && !alcohol;

  async function add() {
    if (!canAdd) return;
    const h = app === 'zelle' ? handle.trim() : handle.trim().replace(/^[@$]/, '');
    await mutate(async (db) => {
      await repo.addExtra(db, party!.id, { label, amount: amt, payeeHandle: h, payeeApp: app });
      track('chip_in_added', { app });
      await repo.updateProfile(db, { [HANDLE_KEY[app]]: h });
    });
    setLabel('');
    setAmount('');
    tapHaptic();
    toast('Added');
  }
  async function pay(e: PartyExtra) {
    if (e.payeeApp === 'zelle') {
      toast(`Open your bank app and send ${money(shareOf(e.amount, going))} with Zelle to ${e.payeeHandle}.`);
      return;
    }
    try {
      track('chip_in_pay_tapped', { app: e.payeeApp });
      await Linking.openURL(payUrl(e.payeeApp, e.payeeHandle, shareOf(e.amount, going), `${party!.title}: ${e.label}`));
    } catch {
      toast(`Could not open ${PAY_APP_NAME[e.payeeApp]}.`, 'warn');
    }
  }
  async function saidPaid(e: PartyExtra) {
    await mutate((db) => repo.markExtraPaid(db, e.id, me));
    successHaptic();
    toast('Thanks. The host will confirm it.');
  }

  return (
    <Screen>
      <BackLink label={party.title} />
      <View style={styles.head}>
        <Text variant="title" accessibilityRole="header">
          Chip in for extras
        </Text>
        <Card tinted>
          <View style={styles.noteRow}>
            <Icon name="info" size={18} color={colors.brass} />
            <Text variant="secondary" style={{ flex: 1 }}>
              {CHIP_IN_NOTE}
            </Text>
          </View>
        </Card>
      </View>

      {extras.length === 0 ? (
        <Card>
          <Text variant="body">No extras yet.</Text>
          <Text variant="secondary">{host ? 'Add food, ice, mixers, cups or the venue below.' : 'The host has not added any.'}</Text>
        </Card>
      ) : null}

      <View style={styles.list}>
        {extras.map((e) => {
          const each = shareOf(e.amount, going);
          const paidMe = e.paidBy.find((p) => p.name === me);
          return (
            <Card key={e.id}>
              <View style={styles.extraTop}>
                <View style={{ flex: 1 }}>
                  <Text variant="h3">{e.label}</Text>
                  <Text variant="caption">
                    {money(e.amount)} total · about {money(each)} each · {PAY_APP_NAME[e.payeeApp]} {PAY_HANDLE_PREFIX[e.payeeApp]}
                    {e.payeeHandle}
                  </Text>
                </View>
                {host ? (
                  <Press onPress={() => mutate((db) => repo.removeExtra(db, e.id))} accessibilityLabel={`Remove ${e.label}`} style={styles.remove}>
                    <Icon name="close" size={16} color={colors.dust} />
                  </Press>
                ) : null}
              </View>

              {!host ? (
                <View style={styles.payRow}>
                  <Button
                    small
                    label={e.payeeApp === 'zelle' ? 'How to pay with Zelle' : `Pay on ${PAY_APP_NAME[e.payeeApp]}`}
                    onPress={() => pay(e)}
                    accessibilityHint={e.payeeApp === 'zelle' ? 'Shows who to pay in your bank app.' : `Opens ${PAY_APP_NAME[e.payeeApp]}. Drinkpicks never holds the money.`}
                  />
                  {paidMe ? (
                    <Text variant="caption" style={{ color: colors.sage }}>
                      {paidMe.confirmed ? 'Host confirmed' : 'You said you paid'}
                    </Text>
                  ) : (
                    <Button small kind="ghost" label="I paid" onPress={() => saidPaid(e)} />
                  )}
                </View>
              ) : null}

              {e.paidBy.length ? (
                <View style={styles.paid}>
                  {e.paidBy.map((p) => (
                    <View key={p.name} style={styles.paidRow}>
                      <Icon name={p.confirmed ? 'check' : 'clock'} size={14} color={p.confirmed ? colors.sage : colors.dust} />
                      <Text variant="caption" style={{ flex: 1 }}>
                        {p.name === me ? 'You' : p.name}: {p.confirmed ? 'confirmed' : 'says they paid'}
                      </Text>
                      {host && !p.confirmed ? <Button small kind="ghost" label="Confirm" onPress={() => mutate((db) => repo.markExtraPaid(db, e.id, p.name, true))} /> : null}
                    </View>
                  ))}
                </View>
              ) : null}
            </Card>
          );
        })}
      </View>

      {host ? (
        <>
          <SectionTitle title="Add an extra" />
          <View style={styles.wrap}>
            {EXTRA_IDEAS.map((x) => (
              <Chip key={x} label={x} selected={label === x} onPress={() => setLabel(x)} />
            ))}
          </View>
          <Field label="What is it for?" placeholder="Wings and snacks" value={label} onChangeText={setLabel} accessibilityLabel="What the extra is for" />
          {alcohol ? (
            <Text variant="caption" style={{ color: colors.wineRose }}>
              {"Chip in can't be for drinks. Add drinks to the list so a guest can bring or gift them."}
            </Text>
          ) : null}
          <Field label="Total amount" placeholder="60" keyboardType="decimal-pad" value={amount} onChangeText={setAmount} accessibilityLabel="Total amount in dollars" />
          <Segmented options={APPS} value={app} onChange={(v) => { setApp(v); setHandle(profile?.[HANDLE_KEY[v]] ?? ''); }} labels={PAY_APP_NAME} />
          <Field
            label={HANDLE_LABEL[app]}
            placeholder={HANDLE_HINT[app]}
            keyboardType={app === 'zelle' ? 'email-address' : 'default'}
            autoCapitalize="none"
            autoCorrect={false}
            value={handle}
            onChangeText={setHandle}
            accessibilityLabel={HANDLE_LABEL[app]}
          />
          <Button label="Add extra" onPress={add} disabled={!canAdd} />
          <Text variant="caption">Guests pay you in {PAY_APP_NAME[app]}. No money moves in Drinkpicks. It only tracks who owes what and who said they paid. You confirm it.</Text>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: 10 },
  noteRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  list: { gap: 10 },
  extraTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  remove: { minWidth: 32, minHeight: 32, alignItems: 'center', justifyContent: 'center' },
  payRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10, flexWrap: 'wrap' },
  paid: { marginTop: 10, gap: 4 },
  paidRow: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
