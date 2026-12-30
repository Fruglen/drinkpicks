import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Linking, Platform, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { ChipRow } from '@/design/components/Chip';
import { Icon } from '@/design/components/Icon';
import { Press } from '@/design/components/Press';
import { SectionTitle } from '@/design/components/Rows';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { fonts } from '@/design/typography';
import { selectHaptic, successHaptic, tapHaptic, warnHaptic } from '@/lib/feel';
import { plural, shortDate, time, weekday } from '@/lib/format';
import { getInvite, type Invite } from '@/lib/invites';
import { useNow } from '@/lib/useNow';
import {
  bestQuote,
  cancelPick,
  closeQuotes,
  dollars,
  getPartyQuotes,
  openQuotes,
  pickQuote,
  QUOTE_HOURS,
  QuotesOff,
  rateStore,
  watchQuotes,
  type PartyQuotes,
  type Quote,
  type QuoteHours,
} from '@/lib/store-quotes';

type Load = { inv: Invite; q: PartyQuotes } | 'none' | 'off' | 'error' | undefined;

const HOUR_LABEL: Record<QuoteHours, string> = { 2: '2 hours', 4: '4 hours', 12: '12 hours', 24: '1 day', 48: '2 days' };
const HOUR_KEYS = QUOTE_HOURS.map(String) as `${QuoteHours}`[];

/** "Today 6 PM", "Fri 6 PM" or "Dec 19, 6 PM". */
function when(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const days = Math.round((new Date(d.toDateString()).getTime() - new Date(now.toDateString()).getTime()) / 86400000);
  if (days === 0) return `today ${time(d)}`;
  if (days === 1) return `tomorrow ${time(d)}`;
  if (days > 1 && days < 7) return `${weekday(d)} ${time(d)}`;
  return `${shortDate(d)}, ${time(d)}`;
}

/** Pickup times to offer: the latest open time before the party and up to three earlier whole hours the same day. */
function pickupChoices(latest: string | null): string[] {
  if (!latest) return [];
  const base = new Date(latest);
  const soonest = Date.now() + 2.5 * 3600000;
  const out = [base.toISOString()];
  for (let h = 1; out.length < 4 && h <= 6; h++) {
    const t = new Date(base.getTime() - h * 3600000);
    t.setMinutes(0, 0, 0);
    if (t.getDate() !== base.getDate() || t.getHours() < 10 || t.getTime() < soonest) break;
    if (!out.includes(t.toISOString())) out.push(t.toISOString());
  }
  return out;
}

const ORDER_LINE: Record<string, { title: string; line: string }> = {
  new: { title: 'Waiting on the store', line: 'The store has your pick and will confirm it soon.' },
  accepted: { title: 'The store is on it', line: 'Your bottles are being set aside.' },
  ready: { title: 'Ready for pickup', line: 'Guests can go buy their bottles now.' },
  completed: { title: 'Picked up', line: 'All done. How was the store?' },
};

export default function StoreQuotes() {
  const now = useNow(30_000);
  const { id } = useLocalSearchParams<{ id: string }>();
  const [data, setData] = useState<Load>(undefined);
  const [busy, setBusy] = useState<string | null>(null);
  const [hours, setHours] = useState<`${QuoteHours}`>('4');
  const [pickup, setPickup] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const live = useRef(true);

  const load = useCallback(async () => {
    try {
      const inv = await getInvite(String(id));
      if (!inv) return live.current && setData('none');
      const q = await getPartyQuotes(inv.id);
      if (live.current) setData({ inv, q });
    } catch (e) {
      if (live.current) setData(e instanceof QuotesOff ? 'off' : 'error');
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      live.current = true;
      load();
      return () => {
        live.current = false;
      };
    }, [load]),
  );

  const inviteId = typeof data === 'object' ? data.inv.id : null;
  useEffect(() => {
    if (!inviteId) return;
    let t: ReturnType<typeof setTimeout> | null = null;
    const stop = watchQuotes(inviteId, () => {
      if (t) clearTimeout(t);
      t = setTimeout(load, 300);
    });
    // Catch up every minute in case a live update was missed.
    const every = setInterval(load, 60000);
    return () => {
      stop();
      clearInterval(every);
      if (t) clearTimeout(t);
    };
  }, [inviteId, load]);

  async function run(key: string, fn: () => Promise<unknown>, done?: string) {
    setBusy(key);
    try {
      await fn();
      if (done) {
        successHaptic();
        toast(done);
      }
      await load();
    } catch (e) {
      warnHaptic();
      Alert.alert('That did not go through', e instanceof Error ? e.message : 'Try again in a moment.');
    } finally {
      setBusy(null);
    }
  }

  if (data === undefined) {
    return (
      <Screen>
        <BackLink label="Party" />
      </Screen>
    );
  }

  if (data === 'none' || data === 'off' || data === 'error') {
    const copy =
      data === 'none'
        ? { title: 'Send the invite first', line: 'Stores quote the drinks on your invite. Send it, then come back here.' }
        : data === 'off'
          ? { title: 'Store quotes are not open yet', line: 'They start in Plano first. This page fills in once they are on.' }
          : { title: 'Quotes did not load', line: 'Check your connection and try again.' };
    return (
      <Screen>
        <BackLink label="Party" />
        <Text variant="title" accessibilityRole="header">Store quotes</Text>
        <Card>
          <Text variant="h3">{copy.title}</Text>
          <Text variant="secondary">{copy.line}</Text>
        </Card>
        {data === 'none' ? <Button label="Set up the invite" onPress={() => router.push({ pathname: '/party/[id]/invite/edit', params: { id: String(id) } })} /> : null}
        {data === 'error' ? <Button kind="secondary" label="Try again" onPress={() => { setData(undefined); load(); }} /> : null}
      </Screen>
    );
  }

  const { inv, q } = data;
  const picked = q.quotes.find((x) => x.bidId === q.pickedBidId) ?? null;
  const others = q.quotes.filter((x) => x.bidId !== q.pickedBidId && x.status === 'active');
  const best = bestQuote(q.quotes);
  const closed = q.on && !q.open && !picked;
  const askAgain = closed && others.length === 0;
  const choices = pickupChoices(q.defaultPickupBy);
  const pickupAt = pickup && choices.includes(pickup) ? pickup : choices[0] ?? null;
  const canPick = !picked && (!!q.pickupBy && new Date(q.pickupBy).getTime() > now);

  function confirmPick(x: Quote) {
    tapHaptic();
    Alert.alert(
      `Pick ${x.store.name}?`,
      `${dollars(x.subtotalCents)} before tax for ${x.covered} of ${plural(x.total, 'bottle')}. Guests see this store on the invite and buy their bottles there. The other stores are told you picked someone else.`,
      [
        { text: 'Not yet', style: 'cancel' },
        { text: 'Pick this store', onPress: () => run(`pick:${x.bidId}`, () => pickQuote(inv.id, x.bidId), `${x.store.name} is your store`) },
      ],
    );
  }

  function confirmCancel() {
    Alert.alert('Drop this store?', 'The store is told to stop setting bottles aside, and guests stop seeing it on the invite. You can ask for quotes again after.', [
      { text: 'Keep it', style: 'cancel' },
      { text: 'Drop the store', style: 'destructive', onPress: () => run('cancel', () => cancelPick(inv.id), 'Store dropped') },
    ]);
  }

  return (
    <Screen>
      <BackLink label="Party" />
      <View style={{ gap: 6 }}>
        <Text variant="title" accessibilityRole="header">Store quotes</Text>
        <Text variant="secondary">Liquor stores near your party price your drink list. Guests buy their bottles at the store you pick. Drinkpicks never sells alcohol.</Text>
      </View>

      {picked && q.order ? (
        <PickedCard
          quote={picked}
          order={q.order}
          busy={busy}
          onRate={(stars) => run('rate', () => rateStore(q.order!.id, stars), 'Thanks for rating the store')}
          onCancel={q.order.status === 'completed' ? undefined : confirmCancel}
        />
      ) : null}

      {!picked && (!q.on || askAgain) ? (
        <Card>
          <View style={styles.row}>
            <View style={styles.tile}>
              <Icon name="pin" size={22} color={colors.brass} />
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="h3">{askAgain ? 'Ask stores again' : 'Ask stores for quotes'}</Text>
              <Text variant="caption">
                {!q.hasPlace
                  ? 'Add where the party is so nearby stores can see it.'
                  : q.storesInRange
                    ? `${plural(q.storesInRange, 'store')} near ${inv.draft.placeLabel || 'your party'} can quote.`
                    : `Stores near ${inv.draft.placeLabel || 'your party'} see your list once you ask.`}
              </Text>
            </View>
          </View>
          {q.hasPlace && choices.length ? (
            <View style={styles.setup}>
              <Text variant="label">Pickup by</Text>
              <ChipRow options={choices} value={pickupAt ?? choices[0]} onChange={(v) => { selectHaptic(); setPickup(v); }} labels={Object.fromEntries(choices.map((c) => [c, when(c)]))} />
              <Text variant="label">Quotes close in</Text>
              <ChipRow options={HOUR_KEYS} value={hours} onChange={(v) => { selectHaptic(); setHours(v); }} labels={Object.fromEntries(HOUR_KEYS.map((h) => [h, HOUR_LABEL[Number(h) as QuoteHours]]))} />
              <Text variant="caption">Stores see the date, the pickup time, about how many guests and the drinks. Never your address or names.</Text>
            </View>
          ) : null}
          {q.hasPlace ? (
            <Button
              label="Ask stores for quotes"
              loading={busy === 'open'}
              disabled={!!busy}
              onPress={() =>
                run('open', async () => {
                  const r = await openQuotes(inv.id, Number(hours) as QuoteHours, pickupAt ?? undefined);
                  toast(r.stores_told ? `${plural(r.stores_told, 'store')} told about your party` : 'Quotes are open');
                  successHaptic();
                })
              }
            />
          ) : (
            <Button kind="secondary" label="Add the address" onPress={() => router.push({ pathname: '/party/[id]/invite/edit', params: { id: String(id) } })} />
          )}
        </Card>
      ) : null}

      {q.open ? (
        <Card tinted>
          <View style={styles.row}>
            <View style={styles.pulse} accessible={false} />
            <View style={{ flex: 1 }}>
              <Text variant="h3">Taking quotes until {when(q.closeAt!)}</Text>
              <Text variant="caption">
                {plural(q.storesTold, 'store')} told · pickup by {when(q.pickupBy!)}
              </Text>
            </View>
          </View>
          <Button small kind="ghost" label="Stop taking quotes" disabled={!!busy} loading={busy === 'close'} onPress={() => run('close', () => closeQuotes(inv.id), 'No new quotes will come in')} />
        </Card>
      ) : null}

      {closed && others.length ? (
        <Text variant="secondary">{canPick ? 'Quotes are closed. Pick one below.' : 'Quotes are closed, and the pickup time has passed.'}</Text>
      ) : null}

      {!picked && q.on && !askAgain ? (
        <>
          <SectionTitle title={others.length ? plural(others.length, 'quote') : 'Quotes'} />
          {others.length === 0 && q.open ? (
            <Card>
              <Text variant="body">No quotes yet.</Text>
              <Text variant="secondary">Stores usually answer within an hour. Quotes show up here as they come in.</Text>
            </Card>
          ) : null}
          {others.map((x, i) => (
            <Animated.View key={x.bidId} entering={FadeInDown.delay(i * 50).duration(260)} layout={LinearTransition.duration(220)}>
              <QuoteCard
                quote={x}
                best={x.bidId === best}
                expanded={open === x.bidId}
                onToggle={() => { selectHaptic(); setOpen(open === x.bidId ? null : x.bidId); }}
                onPick={canPick ? () => confirmPick(x) : undefined}
                busy={busy === `pick:${x.bidId}`}
                disabled={!!busy}
              />
            </Animated.View>
          ))}
        </>
      ) : null}
    </Screen>
  );
}

function Stars({ value, size = 13 }: { value: number; size?: number }) {
  return (
    <View style={styles.stars}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Icon key={n} name="star" size={size} color={n <= Math.round(value) ? colors.brass : colors.line} filled={n <= Math.round(value)} />
      ))}
    </View>
  );
}

function storeLine(x: Quote) {
  const bits = [x.store.miles !== null ? `${x.store.miles} mi` : null, x.readyAt ? `ready ${when(x.readyAt)}` : null].filter(Boolean);
  return bits.join(' · ');
}

function QuoteCard({ quote: x, best, expanded, onToggle, onPick, busy, disabled }: { quote: Quote; best: boolean; expanded: boolean; onToggle: () => void; onPick?: () => void; busy: boolean; disabled: boolean }) {
  const missing = x.total - x.covered;
  return (
    <Card>
      <Press onPress={onToggle} scaleTo={0.99} accessibilityLabel={`${x.store.name}. ${dollars(x.subtotalCents)} before tax. ${x.covered} of ${x.total} bottles. ${storeLine(x)}. ${expanded ? 'Hide' : 'Show'} the prices.`} accessibilityState={{ expanded }}>
        <View style={styles.quoteTop}>
          <View style={{ flex: 1, gap: 3 }}>
            <Text variant="h3">{x.store.name}</Text>
            <Text variant="caption">{storeLine(x)}</Text>
            {x.store.rating ? (
              <View style={styles.row}>
                <Stars value={x.store.rating.avg} />
                <Text variant="captionSm">{x.store.rating.avg.toFixed(1)} · {plural(x.store.rating.count, 'rating')}</Text>
              </View>
            ) : (
              <Text variant="captionSm">New on Drinkpicks</Text>
            )}
          </View>
          <View style={{ alignItems: 'flex-end', gap: 4 }}>
            <Text style={styles.price}>{dollars(x.subtotalCents)}</Text>
            <Text variant="captionSm">before tax</Text>
          </View>
        </View>
        <View style={styles.tags}>
          {best ? <Tag tone="good" label="Best price" /> : null}
          <Tag tone={missing ? 'warn' : 'plain'} label={missing ? `${x.covered} of ${x.total} bottles` : `All ${x.total} bottles`} />
          {x.lines.some((l) => l.swapName) ? <Tag tone="plain" label="Has swaps" /> : null}
          {x.listChanged ? <Tag tone="warn" label="Quoted before your list changed" /> : null}
        </View>
        {x.note ? <Text variant="secondary" style={{ marginTop: 8 }}>“{x.note}”</Text> : null}
      </Press>
      {expanded ? (
        <View style={styles.lines}>
          {x.lines.map((l) => (
            <View key={l.itemId} style={styles.line}>
              <View style={{ flex: 1 }}>
                <Text variant="bodySm" style={!l.available ? styles.out : undefined}>
                  {l.qty} × {l.swapName ?? l.name}
                </Text>
                {l.swapName ? <Text variant="captionSm">Instead of {l.name}</Text> : null}
              </View>
              <Text variant="bodySm" style={!l.available ? styles.outPrice : undefined}>
                {l.available && l.unitCents !== null ? dollars(l.unitCents * l.qty) : 'Out'}
              </Text>
            </View>
          ))}
          {x.store.pickupNote ? <Text variant="caption">Pickup: {x.store.pickupNote}</Text> : null}
          <Text variant="caption">{[x.store.address, x.store.city].filter(Boolean).join(', ')}</Text>
        </View>
      ) : null}
      {onPick ? <Button small label="Pick this store" loading={busy} disabled={disabled} onPress={onPick} style={{ marginTop: 12 }} accessibilityLabel={`Pick ${x.store.name}`} /> : null}
    </Card>
  );
}

function Tag({ label, tone }: { label: string; tone: 'good' | 'warn' | 'plain' }) {
  return (
    <View style={[styles.tag, tone === 'good' && styles.tagGood, tone === 'warn' && styles.tagWarn]}>
      <Text style={[styles.tagText, tone === 'good' && { color: colors.sage }, tone === 'warn' && { color: colors.wineRose }]}>{label}</Text>
    </View>
  );
}

function PickedCard({ quote: x, order, busy, onRate, onCancel }: { quote: Quote; order: NonNullable<PartyQuotes['order']>; busy: string | null; onRate: (n: number) => void; onCancel?: () => void }) {
  const s = ORDER_LINE[order.status] ?? ORDER_LINE.new;
  const ready = order.status === 'ready' || order.status === 'completed';
  const place = [x.store.address, x.store.city, x.store.zip].filter(Boolean).join(', ');
  function directions() {
    const q = encodeURIComponent(`${x.store.name}, ${place}`);
    const url = Platform.OS === 'ios' ? `https://maps.apple.com/?daddr=${q}` : `https://www.google.com/maps/dir/?api=1&destination=${q}`;
    Linking.openURL(url).catch(() => toast('Maps did not open.', 'warn'));
  }
  return (
    <Animated.View entering={FadeInDown.duration(280)}>
      <Card tinted>
        <View style={styles.row}>
          <View style={[styles.tile, ready && styles.tileReady]}>
            <Icon name={ready ? 'check' : 'clock'} size={22} color={ready ? colors.sage : colors.brass} />
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="overline">{s.title}</Text>
            <Text variant="h2">{x.store.name}</Text>
          </View>
        </View>
        <Text variant="secondary">{order.note || s.line}</Text>
        <View style={styles.facts}>
          <Fact label="Total" value={`${dollars(x.subtotalCents)} before tax`} />
          <Fact label="Ready" value={order.readyAt ? when(order.readyAt) : 'Soon'} />
          <Fact label="Bottles" value={`${x.covered} of ${x.total}`} />
        </View>
        <Text variant="caption">{place}{x.store.pickupNote ? `. ${x.store.pickupNote}` : ''}</Text>
        <View style={styles.actions}>
          <Button small kind="secondary" icon="pin" label="Directions" onPress={directions} />
          {x.store.phone ? <Button small kind="secondary" label="Call" onPress={() => Linking.openURL(`tel:${x.store.phone!.replace(/[^\d+]/g, '')}`)} /> : null}
        </View>
        {ready ? (
          <View style={styles.rate}>
            <Text variant="label">{order.rating ? 'Your rating' : 'Rate the store'}</Text>
            <View style={styles.stars}>
              {[1, 2, 3, 4, 5].map((n) => (
                <Press key={n} onPress={() => { selectHaptic(); onRate(n); }} disabled={busy === 'rate'} accessibilityLabel={`${plural(n, 'star')}`} accessibilityState={{ selected: (order.rating ?? 0) >= n }} style={styles.starHit}>
                  <Icon name="star" size={26} color={(order.rating ?? 0) >= n ? colors.brass : colors.line} filled={(order.rating ?? 0) >= n} />
                </Press>
              ))}
            </View>
          </View>
        ) : null}
        {onCancel ? <Button small kind="ghost" label="Drop this store" disabled={!!busy} loading={busy === 'cancel'} onPress={onCancel} /> : null}
      </Card>
    </Animated.View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Text variant="captionSm">{label}</Text>
      <Text variant="h3">{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tile: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.iconTile, alignItems: 'center', justifyContent: 'center' },
  tileReady: { backgroundColor: 'rgba(169,187,165,0.14)' },
  setup: { gap: 10, marginTop: 14, marginBottom: 14 },
  pulse: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.sage, marginHorizontal: 6 },
  quoteTop: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  price: { fontFamily: fonts.serif, fontSize: 28, lineHeight: 32, color: colors.cream, fontVariant: ['tabular-nums'] },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  tag: { borderRadius: 999, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 10, paddingVertical: 4 },
  tagGood: { borderColor: 'rgba(169,187,165,0.45)', backgroundColor: 'rgba(169,187,165,0.1)' },
  tagWarn: { borderColor: 'rgba(217,143,151,0.45)', backgroundColor: 'rgba(217,143,151,0.08)' },
  tagText: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16, color: colors.mist },
  lines: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.raised, gap: 10 },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  out: { color: colors.dust, textDecorationLine: 'line-through' },
  outPrice: { color: colors.wineRose },
  stars: { flexDirection: 'row', gap: 2, alignItems: 'center' },
  starHit: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  facts: { flexDirection: 'row', gap: 10, marginVertical: 12 },
  fact: { flex: 1, gap: 2, backgroundColor: colors.surface, borderRadius: 12, padding: 10, borderWidth: 1, borderColor: colors.raised },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12, flexWrap: 'wrap' },
  rate: { marginTop: 14, gap: 4 },
});
