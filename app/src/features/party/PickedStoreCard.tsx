import { Linking, Platform, StyleSheet, View } from 'react-native';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Icon } from '@/design/components/Icon';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { shortDate, time } from '@/lib/format';
import type { PickedStore } from '@/lib/inviteGuest';

const STATE: Record<PickedStore['status'], string> = {
  new: 'The host picked this store for the party.',
  accepted: 'The store is setting the party bottles aside.',
  ready: 'The party bottles are ready at the store.',
  completed: 'The party bottles were picked up.',
};

/** Where guests buy the bottles they claimed: the store the host picked. Drinkpicks never sells alcohol. */
export function PickedStoreCard({ store, mine }: { store: PickedStore; mine: { name: string; qty: number; cents: number | null }[] }) {
  const place = [store.address, store.city, store.zip].filter(Boolean).join(', ');
  const total = mine.reduce((n, m) => n + (m.cents ?? 0) * m.qty, 0);
  const by = store.pickup_by && store.status !== 'completed' ? `Buy by ${shortDate(store.pickup_by)}, ${time(store.pickup_by)}.` : '';

  function directions() {
    const q = encodeURIComponent(`${store.name}, ${place}`);
    const url = Platform.OS === 'ios' ? `https://maps.apple.com/?daddr=${q}` : `https://www.google.com/maps/dir/?api=1&destination=${q}`;
    Linking.openURL(url).catch(() => toast('Maps did not open.', 'warn'));
  }

  return (
    <Card tinted>
      <View style={styles.row}>
        <View style={styles.tile}>
          <Icon name="bag" size={22} />
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="overline">Where to buy</Text>
          <Text variant="h2">{store.name}</Text>
        </View>
      </View>
      <Text variant="secondary" style={styles.gap}>
        {STATE[store.status]} {by}
      </Text>
      {mine.length ? (
        <View style={styles.list}>
          {mine.map((m) => (
            <View key={m.name} style={styles.line}>
              <Text variant="bodySm" style={{ flex: 1 }}>
                {m.qty} × {m.name}
              </Text>
              <Text variant="bodySm">{m.cents !== null ? `$${((m.cents * m.qty) / 100).toFixed(2)}` : 'Not in their quote'}</Text>
            </View>
          ))}
          {mine.length > 1 && total ? (
            <View style={styles.line}>
              <Text variant="label" style={{ flex: 1 }}>Your bottles</Text>
              <Text variant="label">${(total / 100).toFixed(2)} before tax</Text>
            </View>
          ) : null}
          <Text variant="captionSm">Store prices. You pay the store at the register.</Text>
        </View>
      ) : null}
      {place ? <Text variant="caption" style={styles.gap}>{place}{store.pickup_note ? `. ${store.pickup_note}` : ''}</Text> : null}
      <View style={styles.actions}>
        {place ? <Button small kind="secondary" icon="pin" label="Directions" onPress={directions} /> : null}
        {store.phone ? <Button small kind="secondary" label="Call" onPress={() => Linking.openURL(`tel:${store.phone!.replace(/[^\d+]/g, '')}`)} /> : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tile: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  gap: { marginTop: 10 },
  list: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.oxbloodDark, gap: 8 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12, flexWrap: 'wrap' },
});
