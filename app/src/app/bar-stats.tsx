import { router } from 'expo-router';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { BottleThumb } from '@/design/components/Bottle';
import { Card } from '@/design/components/Card';
import { Icon } from '@/design/components/Icon';
import { EmptyShelf } from '@/design/components/Empty';
import { Press } from '@/design/components/Press';
import { Group, InfoRow, SectionTitle } from '@/design/components/Rows';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { colors } from '@/design/tokens';
import { fonts } from '@/design/typography';
import { barStats, goingOff, goingOffLine, monthReport } from '@/lib/bar-insights';
import { barValue, inventoryCsv } from '@/lib/bar-inventory';
import { toast } from '@/design/components/Toast';
import { hostBadges } from '@/lib/host-badges';
import { useNow } from '@/lib/useNow';
import { useQuery } from '@/state/useQuery';
import { money, plural } from '@/lib/format';
import { useStore } from '@/state/store';

/** "1.4 bottles", "Half a bottle", "A splash". */
function pouredLabel(n: number): string {
  if (n < 0.2) return 'A splash';
  if (n < 0.75) return n < 0.4 ? 'A third of a bottle' : 'Half a bottle';
  const r = Math.round(n * 10) / 10;
  return r === 1 ? '1 bottle' : `${r} bottles`;
}

export default function BarStats() {
  const bar = useStore((s) => s.bar);
  const readings = useStore((s) => s.readings);
  const stats = useMemo(() => barStats(bar, readings), [bar, readings]);
  const soon = useMemo(() => goingOff(bar, readings), [bar, readings]);
  const parties = useStore((s) => s.parties);
  const now = useNow(3_600_000);
  const month = useMemo(() => monthReport(bar, parties, new Date(now)), [bar, parties, now]);
  const zeroProof = useQuery(
    async (db) =>
      (
        await db.first<{ n: number }>(
          `SELECT COUNT(DISTINCT pi.party_id) AS n FROM party_item pi JOIN party p ON p.id = pi.party_id
           WHERE p.is_mine = 1 AND p.is_sample = 0 AND (pi.category = 'Non-alcoholic' OR lower(pi.name) LIKE '%mocktail%' OR lower(pi.name) LIKE '%non-alcoholic%' OR lower(pi.name) LIKE '%zero-proof%')`,
        )
      )?.n ?? 0,
    [],
  );
  const badges = useMemo(() => {
    const hosted = parties.filter((p) => p.isMine && !p.isSample && Date.parse(p.dateTime) <= now);
    return hostBadges({
      hosted: hosted.length,
      biggestParty: Math.max(0, ...hosted.map((p) => p.guestCount)),
      zeroProofParties: zeroProof ?? 0,
      kindsHosted: new Set(hosted.map((p) => p.kind)).size,
      bottles: stats.bottles,
      kinds: stats.kinds.length,
      rated: bar.filter((b) => (b.rating ?? 0) > 0).length,
    });
  }, [parties, now, zeroProof, stats, bar]);
  const earned = badges.filter((b) => b.earned).length;
  const open = (id: string) => router.push({ pathname: '/bottle/[id]', params: { id } });
  const value = useMemo(() => barValue(bar), [bar]);
  const [exporting, setExporting] = useState(false);
  const exportList = async () => {
    setExporting(true);
    try {
      const file = new File(Paths.cache, `drinkpicks-bar-${new Date().toISOString().slice(0, 10)}.csv`);
      if (file.exists) file.delete();
      file.create();
      await file.write(inventoryCsv(bar));
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'My bar for insurance', UTI: 'public.comma-separated-values-text' });
      else toast('Saved the list.');
    } catch {
      toast('Could not make the list. Try again.', 'warn');
    } finally {
      setExporting(false);
    }
  };

  return (
    <Screen>
      <BackLink label="My Bar" />
      <View style={styles.head}>
        <Text variant="title" accessibilityRole="header">
          Bar stats
        </Text>
        <Text variant="secondary">What is on your shelf and what you pour.</Text>
      </View>

      {bar.length === 0 ? (
        <EmptyShelf
          title="No bottles yet"
          body="Add a few bottles. Your stats show up here."
          action="Snap a bottle"
          onAction={() => router.replace({ pathname: '/add-bottle', params: { scan: 'photo' } })}
        />
      ) : (
        <>
          <View style={styles.tiles}>
            <Stat n={String(stats.bottles)} label={stats.bottles === 1 ? 'bottle' : 'bottles'} />
            <Stat n={String(stats.kinds.length)} label={stats.kinds.length === 1 ? 'kind' : 'kinds'} />
            <Stat n={stats.totalPoured ? String(stats.totalPoured) : '0'} label={stats.totalPoured === 1 ? 'bottle poured' : 'bottles poured'} />
          </View>

          <Card tinted accessibilityLabel={monthLine(month)}>
            <Text variant="label" style={{ color: colors.brass }}>{month.past ? `${month.month} recap` : `${month.month} so far`}</Text>
            <Text variant="body">{monthLine(month)}</Text>
          </Card>

          {soon.length ? (
            <View style={{ gap: 10 }}>
              <SectionTitle title="Use soon" />
              <Text variant="caption" style={{ color: colors.mist }}>
                Opened bottles lose their taste over time. These are close.
              </Text>
              {soon.map((u) => (
                <Press key={u.item.id} onPress={() => open(u.item.id)} accessibilityLabel={`${u.item.name}. ${goingOffLine(u)}`} style={styles.row}>
                  <BottleThumb imageUri={u.item.imageUri} name={u.item.name} level={u.item.level} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text variant="h3" style={{ fontSize: 15 }}>{u.item.name}</Text>
                    <Text variant="caption" style={{ color: u.daysLeft <= 0 ? colors.wineRose : colors.brass }}>{goingOffLine(u)}</Text>
                  </View>
                </Press>
              ))}
            </View>
          ) : null}

          {stats.favorite ? (
            <View style={{ gap: 10 }}>
              <SectionTitle title="Your favorite" />
              <Card onPress={() => open(stats.favorite!.id)} accessibilityLabel={`Your favorite: ${stats.favorite.name}, ${stats.favorite.rating} stars`}>
                <View style={styles.rowInner}>
                  <BottleThumb imageUri={stats.favorite.imageUri} name={stats.favorite.name} level={stats.favorite.level} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text variant="h3" style={{ fontSize: 15 }}>{stats.favorite.name}</Text>
                    <Text variant="caption" style={{ color: colors.brass }}>{`${'★'.repeat(stats.favorite.rating ?? 0)}  Your top rating`}</Text>
                  </View>
                </View>
              </Card>
            </View>
          ) : null}

          {stats.mostPoured.length ? (
            <View style={{ gap: 10 }}>
              <SectionTitle title="Poured the most" />
              {stats.mostPoured.map((p, i) => (
                <Press key={p.item.id} onPress={() => open(p.item.id)} accessibilityLabel={`Number ${i + 1}: ${p.item.name}, ${pouredLabel(p.poured)}`} style={styles.row}>
                  <Text style={styles.rank}>{i + 1}</Text>
                  <BottleThumb imageUri={p.item.imageUri} name={p.item.name} level={p.item.level} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text variant="h3" style={{ fontSize: 15 }}>{p.item.name}</Text>
                    <Text variant="caption" style={{ color: colors.mist }}>{pouredLabel(p.poured)}</Text>
                  </View>
                </Press>
              ))}
            </View>
          ) : (
            <Card tinted>
              <Text variant="bodySm">Update how full your bottles are after a party. We&apos;ll show what you pour the most.</Text>
            </Card>
          )}

          <View style={{ gap: 10 }}>
            <SectionTitle title="By kind" />
            <Group>
              {stats.kinds.map((k, i) => (
                <InfoRow key={k.kind} label={k.kind} value={plural(k.count, 'bottle')} last={i === stats.kinds.length - 1} />
              ))}
            </Group>
          </View>

          <View style={{ gap: 10 }}>
            <SectionTitle title="Bar value" />
            <Group>
              {stats.paid != null ? <InfoRow label={`${plural(stats.paidCount, 'bottle')} with a price`} value={money(stats.paid)} /> : null}
              {value.unpriced ? <InfoRow label="No price typed in" value={plural(value.unpriced, 'bottle')} /> : null}
              <InfoRow label={exporting ? 'Making the list…' : 'Export a list for insurance'} onPress={exporting ? undefined : exportList} last />
            </Group>
            <Text variant="caption" style={{ color: colors.mist }}>
              From the prices you typed in. Only you see this. The list is a spreadsheet file (CSV) of every bottle.
            </Text>
          </View>
        </>
      )}

      {bar.length || parties.length ? (
        <Card tinted onPress={() => router.push('/wrapped')} accessibilityLabel="Wrapped. Your year at the bar as a card to share">
          <View style={styles.rowInner}>
            <Icon name="sparkle" size={22} color={colors.brass} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="h3" style={{ fontSize: 15 }}>Wrapped</Text>
              <Text variant="caption" style={{ color: colors.mist }}>Your year at the bar, as a card to share</Text>
            </View>
            <Icon name="chevronRight" size={20} color={colors.brass} strokeWidth={2} />
          </View>
        </Card>
      ) : null}

      <View style={{ gap: 10 }}>
        <SectionTitle title={`Badges (${earned} of ${badges.length})`} />
        <View style={styles.badges}>
          {badges.map((b) => (
            <View key={b.id} style={[styles.badge, !b.earned && styles.badgeOff]} accessible accessibilityLabel={`${b.name}. ${b.earned ? 'Earned.' : `${b.how}. ${b.progress}.`}`}>
              <View style={[styles.badgeIcon, b.earned && { backgroundColor: colors.brass }]}>
                <Icon name={b.earned ? 'star' : 'lock'} size={18} color={b.earned ? colors.ink : colors.dust} />
              </View>
              <Text variant="h3" style={{ fontSize: 14, textAlign: 'center' }}>{b.name}</Text>
              <Text variant="captionSm" style={{ textAlign: 'center', color: b.earned ? colors.brass : colors.mist }}>{b.earned ? 'Earned' : b.how}</Text>
              {!b.earned ? <Text variant="captionSm" style={{ textAlign: 'center' }}>{b.progress}</Text> : null}
            </View>
          ))}
        </View>
      </View>

      <Text variant="captionSm" style={{ textAlign: 'center', marginTop: 4 }}>Please drink responsibly.</Text>
    </Screen>
  );
}

/** "You added 3 bottles, tried 1 new kind (Gin) and hosted 1 party." */
function monthLine(m: { added: number; newKinds: string[]; hosted: number; past: boolean }): string {
  const bits: string[] = [];
  if (m.added) bits.push(`added ${plural(m.added, 'bottle')}`);
  if (m.newKinds.length) bits.push(`tried ${plural(m.newKinds.length, 'new kind')} (${m.newKinds.join(', ')})`);
  if (m.hosted) bits.push(`hosted ${plural(m.hosted, 'party', 'parties')}`);
  if (!bits.length) return m.past ? 'A quiet month. Nothing new on the shelf.' : 'Nothing new yet this month.';
  const list = bits.length > 1 ? `${bits.slice(0, -1).join(', ')} and ${bits[bits.length - 1]}` : bits[0];
  return `You ${list}.`;
}

function Stat({ n, label }: { n: string; label: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${n} ${label}`}>
      <Text style={styles.statN}>{n}</Text>
      <Text variant="caption" style={{ color: colors.mist }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { gap: 6 },
  tiles: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: 16, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.raised },
  statN: { fontFamily: fonts.serif, fontSize: 30, lineHeight: 34, color: colors.cream },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.raised, borderRadius: 16, minHeight: 56 },
  rowInner: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  badge: { width: '31%', flexGrow: 1, alignItems: 'center', gap: 4, padding: 12, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.raised },
  badgeOff: { opacity: 0.75 },
  badgeIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.raised },
  rank: { fontFamily: fonts.bold, fontSize: 15, color: colors.brass, width: 16, textAlign: 'center' },
});
