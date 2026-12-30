import * as Sharing from 'expo-sharing';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { captureRef } from 'react-native-view-shot';
import { BottleThumb } from '@/design/components/Bottle';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { EmptyShelf } from '@/design/components/Empty';
import { SectionTitle } from '@/design/components/Rows';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { fonts } from '@/design/typography';
import { track } from '@/lib/analytics';
import { barWrapped, wrappedLines, wrappedSentence, wrappedYear, type Wrapped } from '@/lib/bar-wrapped';
import { successHaptic } from '@/lib/feel';
import { useNow } from '@/lib/useNow';
import { useStore } from '@/state/store';

/** The card people post. Counts only: no guest names, no prices, no amounts drunk. */
function WrappedCard({ w }: { w: Wrapped }) {
  const lines = wrappedLines(w).slice(0, 4);
  return (
    <LinearGradient colors={['#2A1418', '#160C0E', '#0D0809']} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={styles.card}>
      <Text style={styles.cardOver}>DRINKPICKS WRAPPED</Text>
      <Text style={styles.cardYear}>{w.year}</Text>
      <Text style={styles.cardSub}>Your year at the home bar</Text>
      <View style={styles.cardLines}>
        {lines.map((l) => (
          <View key={l.label} style={styles.cardLine}>
            <Text style={styles.cardBig}>{l.big}</Text>
            <Text style={styles.cardLabel} numberOfLines={2}>{l.label}</Text>
          </View>
        ))}
      </View>
      {w.topRated ? (
        <View style={styles.cardFav}>
          <Text style={styles.cardFavOver}>TOP RATED</Text>
          <Text style={styles.cardFavName} numberOfLines={1}>{w.topRated.name}</Text>
        </View>
      ) : null}
      <View style={{ flex: 1 }} />
      <Text style={styles.cardFoot}>Drinkpicks · 21+ · Please drink responsibly</Text>
    </LinearGradient>
  );
}

export default function WrappedScreen() {
  const bar = useStore((s) => s.bar);
  const parties = useStore((s) => s.parties);
  const now = useNow(3_600_000);
  const year = wrappedYear(new Date(now));
  const w = useMemo(() => barWrapped(bar, parties, year, new Date(now)), [bar, parties, year, now]);
  const cardRef = useRef<ComponentRef<typeof View>>(null);
  const [sharing, setSharing] = useState(false);

  const share = async () => {
    if (!cardRef.current) return;
    setSharing(true);
    try {
      const uri = await captureRef(cardRef, { format: 'png', quality: 1, width: 1080, height: 1920 });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: `Your ${w.year} at the bar`, UTI: 'public.png' });
        successHaptic();
        track('wrapped_shared');
      } else toast('Sharing is not available on this phone.', 'warn');
    } catch {
      toast('Could not make the card. Try again.', 'warn');
    } finally {
      setSharing(false);
    }
  };

  return (
    <Screen footer={w.hasStory ? <Button icon="share" label="Share my Wrapped" onPress={share} loading={sharing} /> : undefined}>
      <BackLink label="My Bar" />
      <View style={styles.head}>
        <Text variant="overline">Drinkpicks Wrapped</Text>
        <Text variant="title" accessibilityRole="header">
          Your {w.year} at the bar
        </Text>
        <Text variant="secondary">The bottles, kinds and parties that made your year.</Text>
      </View>

      {!w.hasStory ? (
        <EmptyShelf
          icon="glass"
          title={`Nothing from ${w.year} yet`}
          body="Add bottles and plan a party. Your Wrapped fills in as you go."
          action="Snap a bottle"
          onAction={() => router.replace({ pathname: '/add-bottle', params: { scan: 'photo' } })}
        />
      ) : (
        <>
          <Animated.View entering={FadeInDown.duration(420)} style={styles.preview} accessible accessibilityLabel={wrappedSentence(w)}>
            <View ref={cardRef} collapsable={false}>
              <WrappedCard w={w} />
            </View>
          </Animated.View>

          {w.topKind || w.busiestMonth || w.biggest ? (
            <View style={{ gap: 10 }}>
              <SectionTitle title="Highlights" />
              <Card>
                <View style={{ gap: 8 }}>
                  {w.topKind ? <Text variant="bodySm">{`Most added kind: ${w.topKind.kind} (${w.topKind.count}).`}</Text> : null}
                  {w.busiestMonth ? <Text variant="bodySm">{`Busiest month: ${w.busiestMonth}.`}</Text> : null}
                  {w.biggest ? <Text variant="bodySm">{`Biggest party: ${w.biggest.title}, ${w.biggest.guestCount} guests.`}</Text> : null}
                </View>
              </Card>
            </View>
          ) : null}

          {w.topRated ? (
            <View style={{ gap: 10 }}>
              <SectionTitle title="Your top rated" />
              <Card onPress={() => router.push({ pathname: '/bottle/[id]', params: { id: w.topRated!.id } })} accessibilityLabel={`Your top rated: ${w.topRated.name}, ${w.topRated.rating} stars`}>
                <View style={styles.row}>
                  <BottleThumb imageUri={w.topRated.imageUri} name={w.topRated.name} level={w.topRated.level} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text variant="h3" style={{ fontSize: 15 }}>{w.topRated.name}</Text>
                    <Text variant="caption" style={{ color: colors.brass }}>{'★'.repeat(w.topRated.rating ?? 0)}</Text>
                  </View>
                </View>
              </Card>
            </View>
          ) : null}
        </>
      )}

      <Text variant="captionSm" style={{ textAlign: 'center', marginTop: 4 }}>
        Please drink responsibly. Plan a ride home on New Year&apos;s Eve.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: 6 },
  preview: { alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  card: { width: 270, height: 480, borderRadius: 22, padding: 24, borderWidth: 1, borderColor: colors.brass, overflow: 'hidden' },
  cardOver: { fontFamily: fonts.bold, fontSize: 10, letterSpacing: 2.4, color: colors.brass },
  cardYear: { fontFamily: fonts.serif, fontSize: 64, lineHeight: 68, color: colors.cream, marginTop: 10 },
  cardSub: { fontFamily: fonts.regular, fontSize: 13, color: colors.champagne },
  cardLines: { gap: 12, marginTop: 22 },
  cardLine: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardBig: { fontFamily: fonts.serif, fontSize: 30, lineHeight: 34, color: colors.emerald, minWidth: 48 },
  cardLabel: { flex: 1, fontFamily: fonts.semibold, fontSize: 13, lineHeight: 17, color: colors.cream },
  cardFav: { marginTop: 18, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, gap: 2 },
  cardFavOver: { fontFamily: fonts.bold, fontSize: 9, letterSpacing: 2, color: colors.dust },
  cardFavName: { fontFamily: fonts.semibold, fontSize: 15, color: colors.champagne },
  cardFoot: { fontFamily: fonts.regular, fontSize: 9, color: colors.dust, textAlign: 'center' },
});
