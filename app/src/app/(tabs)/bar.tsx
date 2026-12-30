import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { File, Paths } from 'expo-file-system';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import { gridColumns, useLayout } from '@/design/layout';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { shelfKinds } from '@/data/catalog';
import { sceneImages } from '@/data/images';
import * as repo from '@/data/repos';
import { BarShelf3D, type BarSnapshot } from '@/bar3d/BarShelf3D';
import { shareBarText } from '@/lib/share';
import { BottleThumb, ShelfGrid } from '@/design/components/Bottle';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { ChipRow } from '@/design/components/Chip';
import { shelvesInUse } from '@/lib/shelves';
import { EmptyShelf } from '@/design/components/Empty';
import { Icon } from '@/design/components/Icon';
import { PicksAILabel } from '@/design/components/PicksAI';
import { Press } from '@/design/components/Press';
import { SectionTitle } from '@/design/components/Rows';
import { Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { colors } from '@/design/tokens';
import { fonts } from '@/design/typography';
import { greeting, plural, shortDate } from '@/lib/format';
import { myHouseholdId } from '@/lib/household';
import { isEmpty, isLow, statusText } from '@/lib/levels';
import { runOutWarnings } from '@/lib/runout';
import { goingOff, goingOffLine } from '@/lib/bar-insights';
import { useNow } from '@/lib/useNow';
import { wrappedSeason, wrappedYear } from '@/lib/bar-wrapped';
import { useStore } from '@/state/store';
import { toast } from '@/design/components/Toast';
import { askReminderPermission } from '@/lib/notifications';
import { pushPermission, type PushPermission } from '@/lib/push';
import { useQuery } from '@/state/useQuery';
import { track } from '@/lib/analytics';

/** Shelf filter: every shelf. */
const ANYWHERE = 'Every shelf';

export default function MyBar() {
  useFocusEffect(useCallback(() => track('bar_opened'), []));
  const { columnWidth: width, height: screenH, wide } = useLayout();
  const heroH = Math.min(300, Math.round(screenH * 0.33));
  const shelfColumns = gridColumns(width, 4, 150);
  const insets = useSafeAreaInsets();
  const { bar, profile, readings, parties, mutate } = useStore();
  const [filter, setFilter] = useState<string>('All');
  const [shelf, setShelf] = useState<string>(ANYWHERE);
  // The 3D back bar is the main view; the flat list stays one tap away.
  const [asList, setAsList] = useState(false);
  const now = useNow();
  const snapshot = useRef<BarSnapshot | null>(null);
  const [sharing, setSharing] = useState(false);
  const params = useLocalSearchParams<{ share?: string }>();

  const lowCount = bar.filter((b) => isLow(b.level) && !isEmpty(b.level)).length;
  const emptyCount = bar.filter((b) => isEmpty(b.level)).length;
  // Only kinds Maya actually owns, in shelf order. No dead-end chips.
  const kinds = useMemo(() => shelfKinds(bar.map((b) => b.category)), [bar]);
  const categories = useMemo(() => ['All', ...kinds], [kinds]);
  const shelves = useMemo(() => shelvesInUse(bar), [bar]);
  const where = shelves.includes(shelf) ? shelf : ANYWHERE;
  const kind = kinds.includes(filter) ? filter : 'All';
  const shown = bar.filter((b) => (kind === 'All' || b.category === kind) && (where === ANYWHERE || b.location === where));

  /** "This is my bar": a picture of the 3D shelf with the real bottles, and an invite to build your own. */
  async function shareBar() {
    if (!shown.length || sharing) return;
    setSharing(true);
    try {
      const data = asList ? null : await snapshot.current?.();
      let url: string | undefined;
      if (data?.startsWith('data:image/jpeg;base64,')) {
        const f = new File(Paths.cache, `my-bar-${Date.now()}.jpg`);
        await f.write(data.slice('data:image/jpeg;base64,'.length), { encoding: 'base64' });
        url = f.uri;
      }
      track('bar_shared', { picture: url ? 1 : 0 });
      await Share.share({ message: shareBarText(profile?.name ?? '', shown), url });
    } catch {
      toast('Could not open the share sheet.', 'warn');
    } finally {
      setSharing(false);
    }
  }

  // Friends > Share my bar opens this screen to send the picture.
  const wantShare = params.share === '1';
  const shareFromFriends = useEffectEvent(() => {
    router.setParams({ share: undefined });
    shareBar();
  });
  useEffect(() => {
    if (!wantShare || !bar.length) return;
    const t = setTimeout(shareFromFriends, 0);
    return () => clearTimeout(t);
  }, [wantShare, bar.length]);
  const refill = bar.filter((b) => isLow(b.level));

  const dismissed = useQuery((db) => repo.kvGet(db, 'runout-dismissed'), []);
  const shared = !!useQuery(myHouseholdId, []);

  // Weekend reminder soft ask: once the bar has bottles, offer it here (not on first launch).
  const askHidden = useQuery((db) => repo.kvGet(db, 'weekend-ask-hidden'), []);
  const [perm, setPerm] = useState<PushPermission | null>(null);
  useFocusEffect(
    useCallback(() => {
      pushPermission().then(setPerm).catch(() => {});
    }, []),
  );
  const showAsk = bar.length > 0 && !!profile && !profile.weekendCheckOn && !askHidden && perm !== null && perm !== 'denied';
  async function turnOnWeekend() {
    const on = await askReminderPermission().catch(() => false);
    setPerm(await pushPermission());
    if (!on) return;
    await mutate((db) => repo.updateProfile(db, { weekendCheckOn: true }));
    toast("Weekend reminder on. We'll tell you what ran low.");
  }
  const hideAsk = () => mutate((db) => repo.kvSet(db, 'weekend-ask-hidden', '1'));
  const warning = useMemo(() => {
    const until: Record<string, string> = dismissed ? JSON.parse(dismissed) : {};
    return runOutWarnings(bar, readings, parties, now).find((w) => !until[w.barItemId] || Date.parse(until[w.barItemId]) < now) ?? null;
  }, [bar, readings, parties, dismissed, now]);
  const soon = useMemo(() => goingOff(bar, readings, now), [bar, readings, now]);
  const warnItem = warning ? bar.find((b) => b.id === warning.barItemId) : null;

  const notNow = (id: string) =>
    mutate(async (db) => {
      const cur: Record<string, string> = JSON.parse((await repo.kvGet(db, 'runout-dismissed')) ?? '{}');
      cur[id] = new Date(Date.now() + 3 * 86_400_000).toISOString();
      await repo.kvSet(db, 'runout-dismissed', JSON.stringify(cur));
    });

  const restock = (id: string, name: string, category: string) => {
    track('restock_tapped', { where: 'bar' });
    return mutate((db) => repo.addRestock(db, { barItemId: id, name, category })).then(() => router.push('/restock'));
  };


  return (
    <Screen inTabs bleedTop>
      {/* Hero: the home bar photo with greeting and counts */}
      <View style={[styles.hero, wide && styles.heroWide, { height: heroH + insets.top }]}>
        <Image source={sceneImages.shelfHero} contentFit="cover" contentPosition={{ left: '50%', top: '30%' }} style={StyleSheet.absoluteFill} accessible accessibilityLabel="Your home bar: lit walnut shelves full of bottles" />
        <LinearGradient
          colors={['rgba(20,13,15,0.55)', 'rgba(20,13,15,0)', 'rgba(20,13,15,0)', colors.ink]}
          locations={[0, 0.3, 0.52, 1]}
          style={StyleSheet.absoluteFill}
        />
        <View style={[styles.header, { top: insets.top + 12 }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.greet}>{`${greeting()}${profile?.name ? ', ' + profile.name : ''}`}</Text>
            <Text style={styles.heroTitle} accessibilityRole="header">My Bar</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Press onPress={() => router.push('/settings')} accessibilityLabel="Settings" style={styles.iconBtn}>
              <Icon name="gear" size={20} color={colors.cream} />
            </Press>
            <Press onPress={() => router.push('/add-bottle')} accessibilityLabel="Add a bottle" style={styles.add}>
              <Icon name="plus" size={18} color={colors.onEmerald} strokeWidth={2.6} />
              <Text style={styles.addText}>Add</Text>
            </Press>
          </View>
        </View>
        {bar.length ? (
          <View style={styles.counts} accessible accessibilityLabel={`${plural(bar.length, 'bottle')}, ${lowCount} low, ${emptyCount} empty`}>
            <CountPill n={bar.length} label={bar.length === 1 ? 'bottle' : 'bottles'} />
            {lowCount ? <CountPill n={lowCount} label="low" warn /> : null}
            {emptyCount ? <CountPill n={emptyCount} label="empty" warn /> : null}
          </View>
        ) : null}
      </View>

      <View style={{ gap: 12, marginTop: -8 }}>
        <SectionTitle
          title="My shelf"
          right={
            <View accessible accessibilityLabel={shared ? 'People in your household can see your bar.' : 'Only you can see your bar.'} style={styles.badge}>
              <Icon name="lock" size={16} color={colors.brass} strokeWidth={2} />
              <Text style={styles.badgeText}>{shared ? 'Your household' : 'Only you'}</Text>
            </View>
          }
        />
        {bar.length ? (
          <>
            {kinds.length > 1 ? <ChipRow options={categories} value={kind} onChange={setFilter} /> : null}
            {shelves.length ? <ChipRow options={[ANYWHERE, ...shelves]} value={where} onChange={setShelf} /> : null}
            {shown.length ? (
              asList ? (
                <ShelfGrid bottles={shown} width={width} columns={shelfColumns} onPress={(b) => router.push({ pathname: '/bottle/[id]', params: { id: b.id } })} />
              ) : (
                <BarShelf3D bottles={shown} width={width} onOpen={(id) => router.push({ pathname: '/bottle/[id]', params: { id } })} onFail={() => setAsList(true)} snapshotRef={snapshot} />
              )
            ) : (
              <Text variant="secondary">{where === ANYWHERE ? `No ${kind.toLowerCase()} on your shelf yet.` : `No ${kind === 'All' ? 'bottles' : kind.toLowerCase()} on ${where} yet.`}</Text>
            )}
            {shown.length ? (
              <View style={styles.barActions}>
                <Press onPress={shareBar} disabled={sharing} accessibilityLabel="Share my bar" accessibilityHint="Sends a picture of your shelf and an invite to build their own bar" style={styles.viewToggle}>
                  <Icon name="share" size={16} color={colors.brass} strokeWidth={2} />
                  <Text style={styles.badgeText}>{sharing ? 'Getting the picture…' : 'Share my bar'}</Text>
                </Press>
                <Press onPress={() => setAsList(!asList)} accessibilityLabel={asList ? 'Show the 3D bar' : 'Show as a list'} style={styles.viewToggle}>
                  <Icon name={asList ? 'bottle' : 'frame'} size={16} color={colors.brass} strokeWidth={2} />
                  <Text style={styles.badgeText}>{asList ? 'Show the 3D bar' : 'Show as a list'}</Text>
                </Press>
              </View>
            ) : null}
          </>
        ) : (
          <EmptyShelf
            title="Add your first bottle"
            body="Snap a photo of a bottle to add it. Or type its name."
            action="Snap a bottle"
            icon="camera"
            onAction={() => router.push({ pathname: '/add-bottle', params: { scan: 'photo' } })}
          />
        )}
      </View>

      {bar.length ? (
        <Card tinted onPress={() => router.push('/weekend-check')} accessibilityLabel={`Weekend bar check. Update your ${plural(bar.length, 'bottle')}`}>
          <View style={styles.rowCenter}>
            <View style={styles.bellTile}>
              <Icon name="bell" size={22} color={colors.cream} strokeWidth={2} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="h3">Weekend bar check</Text>
              <Text variant="bodySm" style={{ color: colors.heroSub }}>{`Update your ${plural(bar.length, 'bottle')}`}</Text>
            </View>
            <Icon name="chevronRight" size={20} color={colors.brass} strokeWidth={2} />
          </View>
          {showAsk ? (
            <View style={{ gap: 10 }}>
              <Text variant="bodySm">Get a reminder each weekend to update your bar. We&apos;ll name the bottles that are low or empty.</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button label="Remind me" small icon="bell" onPress={turnOnWeekend} />
                <Button label="Not now" small kind="ghost" onPress={hideAsk} />
              </View>
            </View>
          ) : null}
        </Card>
      ) : null}

      {bar.length >= 3 ? (
        <Card onPress={() => router.push('/party/new')} accessibilityLabel="Have friends over. Plan a party with what's on your shelf">
          <View style={styles.rowCenter}>
            <Icon name="glass" size={24} color={colors.brass} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="h3" style={{ fontSize: 15 }}>Have friends over</Text>
              <Text variant="caption" style={{ color: colors.mist }}>Plan a party with what&apos;s on your shelf</Text>
            </View>
            <Icon name="chevronRight" size={20} color={colors.brass} strokeWidth={2} />
          </View>
        </Card>
      ) : null}

      {warning && warnItem ? (
        <View style={styles.aiCard}>
          <BottleThumb imageUri={warnItem.imageUri} name={warnItem.name} level={warnItem.level} w={64} h={100} />
          <View style={{ flex: 1, gap: 10 }}>
            <PicksAILabel />
            <Text variant="body" style={{ lineHeight: 22 }}>
              {`Your ${warning.name} runs out in `}
              <Text style={{ fontFamily: fonts.bold }}>{`about ${plural(warning.daysLeft, 'day')}`}</Text>
              {warning.beforeParty ? `. Restock before ${warning.beforeParty.title} on ${shortDate(warning.beforeParty.dateTime)}?` : '. Restock it?'}
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button label="Restock" small onPress={() => restock(warnItem.id, warnItem.name, warnItem.category)} />
              <Button label="Not now" small kind="ghost" onPress={() => notNow(warnItem.id)} />
            </View>
          </View>
        </View>
      ) : null}

      <View style={styles.tiles}>
        <Tile icon="camera" title="Snap a bottle" body="Add it from a photo" onPress={() => router.push({ pathname: '/add-bottle', params: { scan: 'photo' } })} />
        <Tile icon="glass" title="What can I make?" body="Drinks from your bar" onPress={() => router.push('/cocktails')} />
      </View>

      {wrappedSeason(new Date(now)) && (bar.length || parties.length) ? (
        <Card tinted onPress={() => router.push('/wrapped')} accessibilityLabel={`Your ${wrappedYear(new Date(now))} Wrapped. Your year at the bar, ready to share`}>
          <View style={styles.rowCenter}>
            <Icon name="sparkle" size={24} color={colors.brass} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="h3" style={{ fontSize: 15 }}>{`Your ${wrappedYear(new Date(now))} Wrapped`}</Text>
              <Text variant="caption" style={{ color: colors.mist }}>Your year at the bar, ready to share</Text>
            </View>
            <Icon name="chevronRight" size={20} color={colors.brass} strokeWidth={2} />
          </View>
        </Card>
      ) : null}

      {bar.length ? (
        <Card onPress={() => router.push('/bar-stats')} accessibilityLabel={`Bar stats. ${plural(bar.length, 'bottle')}, what you pour the most`}>
          <View style={styles.rowCenter}>
            <Icon name="chart" size={24} color={colors.brass} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="h3" style={{ fontSize: 15 }}>Bar stats</Text>
              <Text variant="caption" style={{ color: colors.mist }}>Your favorites and what you pour the most</Text>
            </View>
            <Icon name="chevronRight" size={20} color={colors.brass} strokeWidth={2} />
          </View>
        </Card>
      ) : null}

      <Card onPress={() => router.push('/tried')} accessibilityLabel="Tried out. Drinks you had at a bar or restaurant">
        <View style={styles.rowCenter}>
          <Icon name="glass" size={24} color={colors.brass} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="h3" style={{ fontSize: 15 }}>Tried out</Text>
            <Text variant="caption" style={{ color: colors.mist }}>Drinks you had at a bar or restaurant</Text>
          </View>
          <Icon name="chevronRight" size={20} color={colors.brass} strokeWidth={2} />
        </View>
      </Card>

      {soon.length ? (
        <View style={{ gap: 10 }}>
          <SectionTitle title="Use soon" />
          {soon.slice(0, 3).map((u) => (
            <Press key={u.item.id} onPress={() => router.push({ pathname: '/bottle/[id]', params: { id: u.item.id } })} accessibilityLabel={`${u.item.name}. Opened. ${goingOffLine(u)}`} style={styles.refill}>
              <BottleThumb imageUri={u.item.imageUri} name={u.item.name} level={u.item.level} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="h3" style={{ fontSize: 15 }}>{u.item.name}</Text>
                <Text variant="caption" style={{ color: u.daysLeft <= 0 ? colors.wineRose : colors.brass }}>{`Opened. ${goingOffLine(u)}`}</Text>
              </View>
            </Press>
          ))}
        </View>
      ) : null}

      {refill.length ? (
        <View style={{ gap: 10 }}>
          <SectionTitle title="Refill soon" />
          {refill.map((b) => (
            <View key={b.id} style={styles.refill}>
              <Press onPress={() => router.push({ pathname: '/bottle/[id]', params: { id: b.id } })} accessibilityLabel={`${b.name}, ${statusText(b.level, b.packSize)}`} style={styles.refillMain}>
                <BottleThumb imageUri={b.imageUri} name={b.name} level={b.level} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="h3" style={{ fontSize: 15 }}>{b.name}</Text>
                  <Text variant="caption" style={{ color: colors.wineRose }}>{statusText(b.level, b.packSize)}</Text>
                </View>
              </Press>
              <Button label="Restock" kind="secondary" small onPress={() => restock(b.id, b.name, b.category)} accessibilityLabel={`Restock ${b.name}`} />
            </View>
          ))}
        </View>
      ) : null}

      <Text variant="captionSm" style={{ textAlign: 'center', marginTop: 4 }}>Please drink responsibly.</Text>
    </Screen>
  );
}

function CountPill({ n, label, warn }: { n: number; label: string; warn?: boolean }) {
  return (
    <View style={styles.pill}>
      <BlurView intensity={20} tint="dark" style={StyleSheet.absoluteFill} />
      <Text style={[styles.pillText, warn && { color: colors.wineRose }]}>
        <Text style={[styles.pillText, { fontFamily: fonts.bold }, warn && { color: colors.wineRose }]}>{n}</Text> {label}
      </Text>
    </View>
  );
}

function Tile({ icon, title, body, onPress }: { icon: 'camera' | 'glass'; title: string; body: string; onPress: () => void }) {
  return (
    <Card onPress={onPress} accessibilityLabel={`${title}. ${body}`} style={{ flex: 1, gap: 8 }}>
      <Icon name={icon} size={24} color={colors.brass} />
      <Text variant="h3" style={{ fontSize: 15 }}>{title}</Text>
      <Text variant="caption" style={{ color: colors.mist }}>{body}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  hero: { marginHorizontal: -20, overflow: 'hidden' },
  // iPad: the photo is a card in the centered column, not a strip cut off at its sides.
  heroWide: { borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  header: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  greet: { fontFamily: fonts.regular, fontSize: 15, color: '#EADDD0', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 8 },
  heroTitle: { fontFamily: fonts.serif, fontSize: 40, lineHeight: 44, color: colors.cream, marginTop: 2, textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 14, textShadowOffset: { width: 0, height: 2 } },
  add: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 44, paddingHorizontal: 18, borderRadius: 22, backgroundColor: colors.emerald, shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 9, shadowOffset: { width: 0, height: 6 } },
  addText: { fontFamily: fonts.bold, fontSize: 15, color: colors.onEmerald },
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(15,9,10,0.6)' },
  counts: { position: 'absolute', left: 20, right: 20, bottom: 14, flexDirection: 'row', gap: 8 },
  pill: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, backgroundColor: 'rgba(15,9,10,0.72)', overflow: 'hidden' },
  pillText: { fontFamily: fonts.regular, fontSize: 14, color: colors.cream },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  badgeText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.brass },
  viewToggle: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, alignSelf: 'center', paddingHorizontal: 12 },
  barActions: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 4 },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  bellTile: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.burgundy, alignItems: 'center', justifyContent: 'center' },
  aiCard: { flexDirection: 'row', gap: 14, padding: 16, borderRadius: 18, backgroundColor: '#1E1517', borderWidth: 1, borderColor: '#3A262B' },
  tiles: { flexDirection: 'row', gap: 10 },
  refill: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingLeft: 8, paddingRight: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.raised, borderRadius: 16 },
  refillMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
});
