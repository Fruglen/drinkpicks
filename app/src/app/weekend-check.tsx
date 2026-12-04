import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import * as repo from '@/data/repos';
import { BottleThumb } from '@/design/components/Bottle';
import { Button } from '@/design/components/Button';
import { EmptyShelf } from '@/design/components/Empty';
import { BackLink, Screen } from '@/design/components/Screen';
import { LevelSegmented } from '@/design/components/Segmented';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { successHaptic } from '@/lib/feel';
import { plural } from '@/lib/format';
import { BUCKET_LEVEL, bucketFor, type Bucket } from '@/lib/levels';
import { useStore } from '@/state/store';
import { track } from '@/lib/analytics';

export default function WeekendCheck() {
  const bar = useStore((s) => s.bar);
  const mutate = useStore((s) => s.mutate);
  const [picks, setPicks] = useState<Record<string, Bucket>>({});
  const [saving, setSaving] = useState(false);

  const current = (id: string, level: number): Bucket => picks[id] ?? bucketFor(level);
  const lowCount = bar.filter((b) => {
    const c = current(b.id, b.level);
    return c === 'low' || c === 'empty';
  }).length;

  // Unchanged bottles keep their exact level (a "Half" at 32% stays 32%).
  // Every bottle still gets a reading, so the check counts as a bar update.
  async function save(then: () => void) {
    setSaving(true);
    try {
      await mutate(async (db) => {
        for (const b of bar) {
          const picked = picks[b.id];
          const level = picked && picked !== bucketFor(b.level) ? BUCKET_LEVEL[picked] : b.level;
          await repo.setLevel(db, b.id, level, 'tap');
          track('level_updated', { where: 'weekend_check' });
        }
        await repo.syncAutoRestock(db);
      });
      successHaptic();
      toast('Bar saved');
      then();
    } catch {
      toast('Could not save. Try again.');
    } finally {
      setSaving(false);
    }
  }

  const footer = bar.length ? (
    <View style={styles.footer}>
      {lowCount > 0 ? (
        <Button
          kind="secondary"
          label={`${lowCount === 1 ? '1 bottle is' : `${lowCount} bottles are`} low. Restock now`}
          onPress={() => save(() => router.replace('/restock'))}
          disabled={saving}
        />
      ) : null}
      <Button label="Save my bar" onPress={() => save(() => (router.canGoBack() ? router.back() : router.replace('/bar')))} loading={saving} />
    </View>
  ) : undefined;

  return (
    <Screen footer={footer}>
      <BackLink label="My Bar" />
      <View style={styles.head}>
        <Text variant="title" accessibilityRole="header">
          Weekend bar check
        </Text>
        <Text variant="secondary">Tap how full each bottle is.</Text>
      </View>

      {bar.length === 0 ? (
        <EmptyShelf title="No bottles yet" body="Add a bottle or snap your shelf first." action="Snap my shelf" onAction={() => router.replace('/scan')} />
      ) : (
        <>
          <Button kind="ghost" small icon="camera" label="Snap one photo instead" onPress={() => router.replace('/scan')} />
          <View style={styles.list} accessibilityLabel={`${plural(bar.length, 'bottle')} to check`}>
            {bar.map((b) => {
              const c = current(b.id, b.level);
              return (
                <View key={b.id} style={styles.row}>
                  <View style={c === 'empty' ? styles.dim : undefined}>
                    <BottleThumb imageUri={b.imageUri} category={b.category} level={BUCKET_LEVEL[c]} w={44} h={58} />
                  </View>
                  <View style={styles.rowBody}>
                    <Text variant="h3" numberOfLines={1}>
                      {b.name}
                    </Text>
                    <LevelSegmented compact value={c} label={`How full is ${b.name}?`} onChange={(v) => setPicks((p) => ({ ...p, [b.id]: v }))} />
                  </View>
                </View>
              );
            })}
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: 6 },
  list: { gap: 10 },
  row: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    padding: 12,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  rowBody: { flex: 1, gap: 8 },
  dim: { opacity: 0.38 },
  footer: { gap: 10 },
});
