import { router } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { BottleThumb } from '@/design/components/Bottle';
import { Card } from '@/design/components/Card';
import { EmptyShelf } from '@/design/components/Empty';
import { Press } from '@/design/components/Press';
import { Group, InfoRow, SectionTitle } from '@/design/components/Rows';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { colors } from '@/design/tokens';
import { fonts } from '@/design/typography';
import { barStats, goingOff, goingOffLine } from '@/lib/bar-insights';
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
  const open = (id: string) => router.push({ pathname: '/bottle/[id]', params: { id } });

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

          {soon.length ? (
            <View style={{ gap: 10 }}>
              <SectionTitle title="Use soon" />
              <Text variant="caption" style={{ color: colors.mist }}>
                Opened bottles lose their taste over time. These are close.
              </Text>
              {soon.map((u) => (
                <Press key={u.item.id} onPress={() => open(u.item.id)} accessibilityLabel={`${u.item.name}. ${goingOffLine(u)}`} style={styles.row}>
                  <BottleThumb imageUri={u.item.imageUri} category={u.item.category} level={u.item.level} />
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
                  <BottleThumb imageUri={stats.favorite.imageUri} category={stats.favorite.category} level={stats.favorite.level} />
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
                  <BottleThumb imageUri={p.item.imageUri} category={p.item.category} level={p.item.level} />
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

          {stats.paid != null ? (
            <View style={{ gap: 10 }}>
              <SectionTitle title="What you paid" />
              <Group>
                <InfoRow label={`${plural(stats.paidCount, 'bottle')} with a price`} value={money(stats.paid)} last />
              </Group>
              <Text variant="caption" style={{ color: colors.mist }}>
                From the prices you typed in. Only you see this.
              </Text>
            </View>
          ) : null}
        </>
      )}

      <Text variant="captionSm" style={{ textAlign: 'center', marginTop: 4 }}>Please drink responsibly.</Text>
    </Screen>
  );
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
  rank: { fontFamily: fonts.bold, fontSize: 15, color: colors.brass, width: 16, textAlign: 'center' },
});
