import * as Sharing from 'expo-sharing';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import * as repo from '@/data/repos';
import type { PartyItem } from '@/data/types';
import { Button } from '@/design/components/Button';
import { EmptyShelf } from '@/design/components/Empty';
import { Icon } from '@/design/components/Icon';
import { DrinkLine } from '@/design/components/PartyBits';
import { Press } from '@/design/components/Press';
import { SectionTitle } from '@/design/components/Rows';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { fonts } from '@/design/typography';
import { track } from '@/lib/analytics';
import { getSharedParty, rateShared } from '@/lib/community';
import { normName } from '@/lib/plan-party';
import { selectHaptic } from '@/lib/feel';
import { plural, shortDate } from '@/lib/format';
import { kindLabel } from '@/lib/party-kinds';
import { useQuery } from '@/state/useQuery';
import { useStore } from '@/state/store';

function Stars({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  return (
    <View style={styles.stars} accessibilityRole="adjustable" accessibilityLabel={`${label}, ${value || 'no'} stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Press key={n} onPress={() => onChange(n === value ? 0 : n)} accessibilityLabel={`${n} star${n > 1 ? 's' : ''} for ${label}`} hitSlop={6} style={styles.star}>
          <Icon name="star" size={22} color={n <= value ? colors.brass : colors.line} filled={n <= value} />
        </Press>
      ))}
    </View>
  );
}

/** The card people post: party name, date and the drinks with stars. No names of guests. */
function RecapCard({ title, sub, items }: { title: string; sub: string; items: PartyItem[] }) {
  const top = [...items].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)).slice(0, 6);
  return (
    <View style={styles.card}>
      <Text style={styles.cardOver}>WHAT WE DRANK</Text>
      <Text style={styles.cardTitle} numberOfLines={2}>{title}</Text>
      <Text style={styles.cardSub}>{sub}</Text>
      <View style={{ gap: 14, marginTop: 24 }}>
        {top.map((it) => (
          <View key={it.id} style={styles.cardRow}>
            <Text style={styles.cardDrink} numberOfLines={1}>{it.name}</Text>
            <Text style={styles.cardStars}>{it.rating ? '★'.repeat(it.rating) + '☆'.repeat(5 - it.rating) : ''}</Text>
          </View>
        ))}
      </View>
      <View style={{ flex: 1 }} />
      <Text style={styles.cardFoot}>Planned with Drinkpicks · 21+ · Please drink responsibly</Text>
    </View>
  );
}

export default function PastParty() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const party = useStore((s) => s.parties.find((p) => p.id === id));
  const mutate = useStore((s) => s.mutate);
  const version = useStore((s) => s.version);
  const items = useQuery((db) => repo.listItems(db, id), [id, version]);
  const cardRef = useRef<ComponentRef<typeof View>>(null);
  const remote = useRef<Map<string, string> | null>(null);
  const [sharing, setSharing] = useState(false);

  if (!party) {
    return (
      <Screen>
        <BackLink label="Parties" />
        <EmptyShelf icon="calendar" title="This party isn't here" action="Back to Parties" onAction={() => router.replace('/parties')} />
      </Screen>
    );
  }

  const line = [shortDate(party.dateTime), party.guestCount ? plural(party.guestCount, 'guest') : null, party.isMine ? 'Your party' : party.hostName ? `Hosted by ${party.hostName}` : null]
    .filter(Boolean)
    .join(' · ');
  const rated = (items ?? []).filter((i) => i.rating);

  const rate = async (it: PartyItem, n: number) => {
    selectHaptic();
    await mutate((db) => repo.setItemRating(db, it.id, n));
    track('recap_rated', { stars: n });
    // If the party has a share link, the rating also counts there (anonymous device key).
    const token = party.shareToken;
    if (token && n > 0) {
      (async () => {
        if (!remote.current) {
          const shared = await getSharedParty(token);
          remote.current = new Map((shared?.items ?? []).map((x) => [normName(x.name), x.id]));
        }
        const rid = remote.current.get(normName(it.name));
        if (rid) await rateShared(token, rid, n);
      })().catch(() => {});
    }
  };

  const shareCard = async () => {
    if (!cardRef.current) return;
    setSharing(true);
    try {
      const uri = await captureRef(cardRef, { format: 'png', quality: 1, width: 1080, height: 1920 });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share your party recap', UTI: 'public.png' });
        track('recap_shared');
      } else toast('Sharing is not available on this phone.', 'warn');
    } catch {
      toast('Could not make the card. Try again.', 'warn');
    } finally {
      setSharing(false);
    }
  };

  return (
    <Screen
      footer={
        items?.length ? (
          <View style={{ gap: 10 }}>
            {rated.length ? <Button icon="share" label="Share the recap card" onPress={shareCard} loading={sharing} /> : null}
            <Button kind={rated.length ? 'secondary' : 'primary'} icon="copy" label="Use this list for my party" onPress={() => router.push({ pathname: '/party/new', params: { copy: party.id } })} />
          </View>
        ) : undefined
      }>
      <BackLink label="Parties" />
      <View style={styles.head}>
        <Text variant="overline">{party.isMine ? 'My past party' : "A friend's past party"}</Text>
        <Text variant="title" accessibilityRole="header">
          {party.title}
        </Text>
        <Text variant="secondary">{line}</Text>
      </View>
      <SectionTitle title="Rate what you drank" />
      <Text variant="caption">Tap the stars. Your ratings make the recap card and help plan the next party.</Text>
      {items && items.length === 0 ? <Text variant="secondary">No drinks were listed.</Text> : null}
      <View style={styles.list}>
        {(items ?? []).map((it) => (
          <DrinkLine
            key={it.id}
            name={it.name}
            note={`${it.qty} ${it.unit ?? (it.qty === 1 ? 'bottle' : 'bottles')}${it.wentFast ? ' · Went fast' : ''}`}
            imageKey={it.imageKey}
            category={it.imageKey ? it.category : null}
            right={<Stars value={it.rating ?? 0} onChange={(n) => rate(it, n)} label={it.name} />}
          />
        ))}
      </View>

      {rated.length ? (
        <>
          <SectionTitle title="Your recap card" />
          <View style={styles.preview} accessible accessibilityLabel={`Recap card for ${party.title}`}>
            <View ref={cardRef} collapsable={false}>
              <RecapCard title={party.title} sub={`${kindLabel(party.kind, party.kindLabel)} · ${shortDate(party.dateTime)}`} items={rated} />
            </View>
          </View>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: 6 },
  list: { gap: 10 },
  stars: { flexDirection: 'row' },
  star: { padding: 2 },
  preview: { alignItems: 'center' },
  card: { width: 270, height: 480, borderRadius: 18, padding: 22, backgroundColor: '#1E1215', borderWidth: 1, borderColor: colors.brass },
  cardOver: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 2, color: colors.brass },
  cardTitle: { fontFamily: fonts.bold, fontSize: 26, lineHeight: 30, color: colors.cream, marginTop: 8 },
  cardSub: { fontFamily: fonts.regular, fontSize: 13, color: colors.champagne, marginTop: 4 },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardDrink: { flex: 1, fontFamily: fonts.semibold, fontSize: 15, color: colors.cream },
  cardStars: { fontFamily: fonts.regular, fontSize: 14, color: colors.brass },
  cardFoot: { fontFamily: fonts.regular, fontSize: 10, color: colors.dust, textAlign: 'center' },
});
