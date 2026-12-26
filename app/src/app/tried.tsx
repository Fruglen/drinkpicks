import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import * as repo from '@/data/repos';
import type { TriedDrink } from '@/data/repos';
import { Button } from '@/design/components/Button';
import { EmptyShelf } from '@/design/components/Empty';
import { Field } from '@/design/components/Field';
import { Icon } from '@/design/components/Icon';
import { Press } from '@/design/components/Press';
import { BackLink, Screen } from '@/design/components/Screen';
import { Sheet } from '@/design/components/Sheet';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { selectHaptic, successHaptic } from '@/lib/feel';
import { plural, shortDate } from '@/lib/format';
import { useStore } from '@/state/store';
import { useQuery } from '@/state/useQuery';

type Draft = { id: string | null; name: string; place: string; rating: number | null; notes: string };
const EMPTY: Draft = { id: null, name: '', place: '', rating: null, notes: '' };

/** Drinks tried out at a bar or restaurant, so you remember the good ones. Only on this phone. */
export default function Tried() {
  const mutate = useStore((s) => s.mutate);
  const wishlist = useStore((s) => s.wishlist);
  const list = useQuery((db) => repo.listTried(db), []);
  const [draft, setDraft] = useState<Draft | null>(null);

  const wished = (name: string) => wishlist.some((w) => w.name.toLowerCase() === name.toLowerCase());

  async function save() {
    if (!draft || !draft.name.trim()) return;
    const d = draft;
    await mutate((db) =>
      d.id
        ? repo.updateTried(db, d.id, { name: d.name, place: d.place || null, rating: d.rating, notes: d.notes || null })
        : repo.addTried(db, { name: d.name, place: d.place || null, rating: d.rating, notes: d.notes || null }).then(() => {}),
    );
    successHaptic();
    setDraft(null);
    toast(d.id ? 'Saved' : `${d.name.trim()} is on your Tried out list`);
  }

  function remove(t: TriedDrink) {
    Alert.alert(`Delete ${t.name}?`, 'It comes off your Tried out list.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await mutate((db) => repo.deleteTried(db, t.id));
          setDraft(null);
        },
      },
    ]);
  }

  async function wish(t: TriedDrink) {
    const added = await mutate((db) => repo.toggleWish(db, { name: t.name }));
    toast(added ? `${t.name} is on your wishlist` : `${t.name} is off your wishlist`);
  }

  return (
    <Screen footer={<Button label="Add a drink you tried" icon="plus" onPress={() => setDraft(EMPTY)} />}>
      <BackLink label="My Bar" />
      <View style={{ gap: 6 }}>
        <Text variant="title" accessibilityRole="header">
          Tried out
        </Text>
        <Text variant="secondary">Drinks you had at a bar or restaurant. Remember the good ones.</Text>
      </View>

      {list && !list.length ? (
        <EmptyShelf icon="glass" title="Nothing here yet" body="Had a great cocktail out? Save its name, the place and what you thought." action="Add a drink you tried" onAction={() => setDraft(EMPTY)} />
      ) : null}

      <View style={{ gap: 10 }}>
        {(list ?? []).map((t) => (
          <Press
            key={t.id}
            onPress={() => setDraft({ id: t.id, name: t.name, place: t.place ?? '', rating: t.rating, notes: t.notes ?? '' })}
            accessibilityLabel={`${t.name}${t.place ? ` at ${t.place}` : ''}. ${t.rating ? `${t.rating} of 5 stars. ` : ''}${shortDate(t.triedAt)}.`}
            accessibilityHint="Opens it to change or delete"
            style={styles.row}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="h3" style={{ fontSize: 15 }}>{t.name}</Text>
              <Text variant="caption" style={{ color: colors.mist }}>{[t.place, shortDate(t.triedAt)].filter(Boolean).join(' · ')}</Text>
              {t.rating ? <Text style={styles.stars}>{'★'.repeat(t.rating)}{'☆'.repeat(5 - t.rating)}</Text> : null}
              {t.notes ? <Text variant="bodySm" numberOfLines={2}>{t.notes}</Text> : null}
            </View>
            <Press onPress={() => wish(t)} accessibilityLabel={wished(t.name) ? `Take ${t.name} off your wishlist` : `Add ${t.name} to your wishlist`} hitSlop={10} style={styles.heart}>
              <Icon name="heart" size={22} color={wished(t.name) ? colors.wineRose : colors.dust} filled={wished(t.name)} />
            </Press>
          </Press>
        ))}
      </View>
      {list?.length ? <Text variant="caption" style={{ textAlign: 'center' }}>{plural(list.length, 'drink')} · only you can see this</Text> : null}
      <Text variant="captionSm" style={{ textAlign: 'center' }}>Please drink responsibly. Plan a ride home.</Text>

      <Sheet visible={!!draft} onClose={() => setDraft(null)} title={draft?.id ? 'Your drink' : 'Add a drink you tried'}>
        {draft ? (
          <>
            <Field label="Drink" value={draft.name} onChangeText={(name) => setDraft({ ...draft, name })} maxLength={80} placeholder="Paper Plane" autoFocus={!draft.id} />
            <Field label="Where (optional)" value={draft.place} onChangeText={(place) => setDraft({ ...draft, place })} maxLength={80} placeholder="Bar or restaurant" />
            <Text variant="label">Your rating</Text>
            <View style={{ flexDirection: 'row', gap: 4 }}>
              {[1, 2, 3, 4, 5].map((n) => {
                const on = (draft.rating ?? 0) >= n;
                return (
                  <Press
                    key={n}
                    accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`}
                    accessibilityState={{ selected: on }}
                    onPress={() => {
                      selectHaptic();
                      setDraft({ ...draft, rating: draft.rating === n ? null : n });
                    }}
                    style={styles.star}>
                    <Icon name="star" size={28} color={on ? colors.brass : colors.dust} filled={on} strokeWidth={1.6} />
                  </Press>
                );
              })}
            </View>
            <Field label="Notes (optional)" value={draft.notes} onChangeText={(notes) => setDraft({ ...draft, notes })} maxLength={300} multiline placeholder="What was in it, what you liked" style={styles.notes} />
            <Button label="Save" onPress={save} disabled={!draft.name.trim()} />
            {draft.id ? <Button kind="danger" label="Delete" onPress={() => list && remove(list.find((t) => t.id === draft.id)!)} /> : null}
          </>
        ) : null}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.raised },
  heart: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  stars: { fontSize: 14, color: colors.brass, letterSpacing: 1 },
  star: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  notes: { minHeight: 90, paddingTop: 12, textAlignVertical: 'top' },
});
