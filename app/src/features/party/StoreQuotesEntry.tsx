import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Card } from '@/design/components/Card';
import { Icon } from '@/design/components/Icon';
import { Text } from '@/design/components/Text';
import { colors } from '@/design/tokens';
import { isSignedIn } from '@/lib/community';
import { plural } from '@/lib/format';
import { getInvite } from '@/lib/invites';
import { dollars, getPartyQuotes, type PartyQuotes } from '@/lib/store-quotes';

/** One line on where store quotes stand. */
function summary(q: PartyQuotes): { title: string; line: string } {
  const picked = q.quotes.find((x) => x.bidId === q.pickedBidId);
  if (picked && q.order) {
    const state = { new: 'waiting on the store', accepted: 'bottles set aside', ready: 'ready for pickup', completed: 'picked up' }[q.order.status];
    return { title: picked.store.name, line: `${dollars(picked.subtotalCents)} before tax · ${state}` };
  }
  const live = q.quotes.filter((x) => x.status === 'active');
  if (q.open) {
    if (!live.length) return { title: 'Waiting for quotes', line: `${plural(q.storesTold, 'store')} told about your party` };
    const low = Math.min(...live.map((x) => x.subtotalCents));
    return { title: plural(live.length, 'quote'), line: `From ${dollars(low)} · pick one` };
  }
  if (q.on && live.length) return { title: plural(live.length, 'quote'), line: 'Quotes are closed. Pick one.' };
  return { title: 'Get store quotes', line: 'Stores near you price the list. Guests buy there.' };
}

/**
 * The way into store quotes from the party screen (host only, once the invite is out).
 * Stays hidden when the server has no store quotes yet, so nothing shows that the host cannot use.
 */
export function StoreQuotesEntry({ partyId }: { partyId: string }) {
  const [q, setQ] = useState<PartyQuotes | null>(null);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      (async () => {
        if (!(await isSignedIn())) return live && setQ(null);
        const inv = await getInvite(partyId).catch(() => null);
        if (!inv || inv.status !== 'active') return live && setQ(null);
        const r = await getPartyQuotes(inv.id).catch(() => null);
        if (live) setQ(r);
      })();
      return () => {
        live = false;
      };
    }, [partyId]),
  );

  if (!q) return null;
  const s = summary(q);
  return (
    <Card onPress={() => router.push({ pathname: '/party/[id]/quotes', params: { id: partyId } })} accessibilityLabel={`Store quotes. ${s.title}. ${s.line}.`}>
      <View style={styles.row}>
        <View style={styles.icon}>
          <Icon name="bag" size={22} />
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="h3">{s.title}</Text>
          <Text variant="caption">{s.line}</Text>
        </View>
        <Icon name="chevronRight" size={18} color={colors.dust} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.iconTile, alignItems: 'center', justifyContent: 'center' },
});
