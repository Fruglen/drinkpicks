import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { track } from '@/lib/analytics';
import { SHOW_STORE_QUOTES, STORE_OFFERS_ON } from '@/lib/flags';
import { dayDate } from '@/lib/format';
import { offerLine, openChat, partyOffers, type StoreOffer } from '@/lib/stores';
import { useStore } from '@/state/store';

/** A date-only value (2026-12-18) as "Fri, Dec 18", without the time zone moving it a day. */
export const dayOnly = (d: string) => dayDate(`${d.slice(0, 10)}T12:00:00`);

/**
 * Offers from licensed liquor stores near the party, for the host and for guests bringing drinks.
 * Tap Message to ask the store a question, then go to the store and buy there.
 */
export function StoreOffers({ partyId, who }: { partyId: string; who: 'host' | 'guest' }) {
  const name = useStore((s) => s.profile?.name ?? '');
  const [offers, setOffers] = useState<StoreOffer[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!STORE_OFFERS_ON) return;
    partyOffers(partyId).then(setOffers).catch(() => setOffers(null));
  }, [partyId]);

  if (!STORE_OFFERS_ON || !offers) return null;

  async function message(o: StoreOffer) {
    if (!o.chat && !name.trim()) return toast('Add your name in Settings first, so the store knows who is asking.', 'warn');
    setBusy(o.id);
    try {
      const id = o.chat ?? (await openChat(o.id, name));
      if (!o.chat) track('store_chat_opened', { who });
      router.push({ pathname: '/stores/chat/[id]', params: { id } });
    } catch {
      toast('Could not open the chat. Try again.', 'warn');
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card>
      <Text variant="h3">Store offers</Text>
      <Text variant="secondary">
        {offers.length
          ? 'Licensed stores near the party offered to have these drinks ready. Message a store, then buy at the store.'
          : who === 'host'
            ? 'No store offers yet. Licensed stores in your city can offer to have your list ready.'
            : 'No store offers yet.'}
      </Text>
      {offers.map((o) => {
        const line = offerLine(o, SHOW_STORE_QUOTES, dayOnly);
        return (
          <View key={o.id} style={styles.row}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="body">{o.store}</Text>
              <Text variant="caption">{o.address}</Text>
              <Text variant="secondary">{o.note}</Text>
              {line ? <Text variant="caption" style={{ color: colors.brass }}>{line}</Text> : null}
            </View>
            <Button small kind="secondary" label="Message" onPress={() => message(o)} loading={busy === o.id} accessibilityLabel={`Message ${o.store}`} />
          </View>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
});
