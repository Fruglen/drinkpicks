import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import * as repo from '@/data/repos';
import { Button } from '@/design/components/Button';
import { Chip } from '@/design/components/Chip';
import { Field } from '@/design/components/Field';
import { SectionTitle } from '@/design/components/Rows';
import { BackLink, Screen } from '@/design/components/Screen';
import { Stepper } from '@/design/components/Stepper';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { successHaptic } from '@/lib/feel';
import { dayDate } from '@/lib/format';
import { defaultTitle, isPartyKind, PARTY_KINDS, type PartyKind } from '@/lib/party-kinds';
import { firstDay, hourFor, openHours, partyHourLabel, partyStart } from '@/lib/party-when';
import { takePendingPlan } from '@/lib/plan-party';
import { useNow } from '@/lib/useNow';
import { useStore } from '@/state/store';
import { track } from '@/lib/analytics';


export default function NewParty() {
  // ?copy=<partyId> starts the list from a past party ("Use this list for my party").
  // ?plan=1 takes the list from "Plan with AI".
  const params = useLocalSearchParams<{ copy?: string; plan?: string; title?: string; guests?: string; kind?: string }>();
  const { copy } = params;
  const [plan] = useState(() => (params.plan ? takePendingPlan() : null));
  const now = useNow();
  const mutate = useStore((s) => s.mutate);
  const parties = useStore((s) => s.parties);
  const source = copy ? parties.find((p) => p.id === copy) : undefined;
  const [kind, setKind] = useState<PartyKind>(() => plan?.kind ?? source?.kind ?? (isPartyKind(params.kind) ? params.kind : 'birthday'));
  const [customKind, setCustomKind] = useState(plan?.customKind ?? source?.kindLabel ?? '');
  const [title, setTitle] = useState(params.title ?? '');
  const [place, setPlace] = useState('Your place');
  // Start on the next Saturday, so the button works right away. Tap another day to change it.
  const [pickedDay, setDayOffset] = useState<number | null>(() => (6 - new Date().getDay() + 7) % 7 || 7);
  const [pickedHour, setHour] = useState<number>(20);
  const [guests, setGuests] = useState(Number(params.guests) || 10);
  const [saving, setSaving] = useState(false);

  const today = new Date(now);
  const first = firstDay(today);
  const days = Array.from({ length: 22 - first }, (_, i) => i + first).map((n) => ({ n, label: n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : dayDate(partyStart(n, 12, today)) }));
  // Late at night, with the screen left open, Today can run out of hours.
  const dayOffset = pickedDay === 0 && first === 1 ? null : pickedDay;
  const hours = openHours(dayOffset, today);
  const hour = hourFor(dayOffset, pickedHour, today);
  const finalTitle = title.trim() || defaultTitle(kind, customKind);
  const ready = dayOffset !== null && hour !== null && (kind !== 'other' || customKind.trim().length > 0 || title.trim().length > 0);

  async function create() {
    if (!ready || dayOffset === null || hour === null) return;
    setSaving(true);
    try {
      const when = partyStart(dayOffset, hour, new Date());
      const id = await mutate(async (db) => {
        const pid = await repo.createParty(db, {
          title: finalTitle,
          dateTime: when.toISOString(),
          place: place.trim() || null,
          guestCount: guests,
          kind,
          kindLabel: kind === 'other' ? customKind.trim() || title.trim() : null,
          crowd: plan?.crowd ?? source?.crowd ?? null,
          likes: plan?.likes ?? source?.likes ?? [],
        });
        if (source) await repo.copyItems(db, source.id, pid);
        for (const l of plan?.lines ?? []) {
          await repo.addItem(db, pid, { name: l.name, category: l.category, imageKey: l.imageKey, qty: l.qty, unit: l.unit, source: l.have ? 'from_bar' : 'needed', barItemId: l.barItemId });
        }
        return pid;
      });
      track('party_created', { kind, from: source ? 'copy' : plan ? 'ai_plan' : 'blank' });
      successHaptic();
      toast(source ? `Party made with ${source.title}'s list` : plan ? 'Party made with your Picks list' : 'Party made');
      router.replace(`/party/${id}`);
    } catch {
      toast('Could not save. Try again.', 'warn');
      setSaving(false);
    }
  }

  return (
    <Screen footer={<Button label="Make the party" onPress={create} disabled={!ready} loading={saving} />}>
      <BackLink label="Parties" />
      <View style={styles.head}>
        <Text variant="title" accessibilityRole="header">
          Plan a party
        </Text>
        {source ? <Text variant="secondary">Starting from the list for {source.title}.</Text> : null}
        {plan ? <Text variant="secondary">Your Picks list ({plan.lines.length} items) comes with it.</Text> : null}
      </View>

      <SectionTitle title="What kind of party?" />
      <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel="Party type">
        {PARTY_KINDS.map((k) => (
          <Chip key={k.id} label={k.label} selected={kind === k.id} onPress={() => setKind(k.id)} />
        ))}
      </View>
      {kind === 'other' ? (
        <Field label="Name the kind of party" placeholder="Housewarming" value={customKind} onChangeText={setCustomKind} maxLength={40} accessibilityLabel="Kind of party" />
      ) : null}

      <Field label="Name" placeholder={defaultTitle(kind, customKind)} value={title} onChangeText={setTitle} returnKeyType="next" maxLength={60} accessibilityLabel="Party name" hint="Optional" />
      <Field label="Where" placeholder="Your place" value={place} onChangeText={setPlace} accessibilityLabel="Where is the party?" />

      <SectionTitle title="Day" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {days.map((d) => (
          <Chip key={d.n} label={d.label} selected={dayOffset === d.n} onPress={() => setDayOffset(d.n)} />
        ))}
      </ScrollView>

      <SectionTitle title="Time" />
      <View style={styles.wrap}>
        {hours.map((h) => (
          <Chip key={h} label={partyHourLabel(h)} selected={hour === h} onPress={() => setHour(h)} />
        ))}
      </View>

      <SectionTitle title="Guests" />
      <View style={styles.guestRow}>
        <Text variant="secondary" style={{ flex: 1 }}>
          About how many, including you?
        </Text>
        <Stepper value={guests} onChange={setGuests} min={1} max={200} label="Number of guests" />
      </View>
      <Text variant="caption">Next, add drinks. Guests can claim a bottle to bring.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: 6 },
  chips: { gap: 8, paddingRight: 20 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  guestRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
