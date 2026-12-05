import Slider from '@react-native-community/slider';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { imageFor, kindPhoto } from '@/data/images';
import * as repo from '@/data/repos';
import { Silhouette } from '@/design/components/Bottle';
import { Button } from '@/design/components/Button';
import { Chip } from '@/design/components/Chip';
import { EmptyShelf } from '@/design/components/Empty';
import { Field } from '@/design/components/Field';
import { Icon } from '@/design/components/Icon';
import { LiquidLine } from '@/design/components/LiquidLine';
import { LiquidVeil } from '@/design/components/LiquidVeil';
import { BackWall, BottlePhoto, ShelfStrip } from '@/design/components/LitShelf';
import { Press } from '@/design/components/Press';
import { Group, InfoRow, SectionTitle } from '@/design/components/Rows';
import { BackLink, Screen } from '@/design/components/Screen';
import { LevelSegmented } from '@/design/components/Segmented';
import { Sheet } from '@/design/components/Sheet';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { ToggleRow } from '@/design/components/Toggle';
import { colors } from '@/design/tokens';
import { fonts } from '@/design/typography';
import { selectHaptic, tapHaptic } from '@/lib/feel';
import { shortDate } from '@/lib/format';
import { PURCHASE_STORES as STORES } from '@/data/catalog';
import { BUCKET_LEVEL, BUCKETS, clampLevel, isEmpty, leftOf, levelHeadline, levelOf, LOW } from '@/lib/levels';
import { Stepper } from '@/design/components/Stepper';
import { useNow } from '@/lib/useNow';
import { useStore } from '@/state/store';
import { track } from '@/lib/analytics';

export default function BottleDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { bar, parties, mutate } = useStore();
  const item = bar.find((b) => b.id === id);
  const now = useNow();
  const [drag, setDrag] = useState<number | null>(null);
  const level = drag ?? item?.level ?? 0;
  const [notes, setNotes] = useState(item?.notes ?? '');
  const [storeSheet, setStoreSheet] = useState(false);
  const [partySheet, setPartySheet] = useState(false);

  if (!item) {
    return (
      <Screen>
        <BackLink label="My Bar" />
        <EmptyShelf title="This bottle isn't on your shelf" body="It may have been deleted." action="Back to My Bar" onAction={() => router.replace('/bar')} />
      </Screen>
    );
  }

  const low = level < LOW;
  const statusColor = low ? colors.wineRose : colors.brass;
  const pack = item.packSize && item.packSize > 0 ? item.packSize : null;
  const left = pack ? leftOf(level, pack) : 0;
  const pct = pack ? `${left}/${pack}` : `${Math.round(clampLevel(level) * 100)}%`;
  const src = imageFor(item.imageUri, item.category);
  const myParties = parties.filter((p) => p.isMine && Date.parse(p.dateTime) > now - 86_400_000);

  const saveLevel = (l: number) => {
    track('level_updated', { where: 'bottle' });
    return mutate((db) => repo.setLevel(db, item.id, l, 'tap'));
  };

  const remove = () =>
    Alert.alert(`Delete ${item.name}?`, 'It leaves My Bar and your restock list.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await mutate((db) => repo.deleteBarItem(db, item.id));
          toast(`${item.name} deleted`);
          router.back();
        },
      },
    ]);

  const addToParty = async (partyId: string, title: string) => {
    await mutate((db) =>
      repo.addItem(db, partyId, {
        name: item.name, category: item.category, imageKey: item.imageUri, barItemId: item.id, source: isEmpty(item.level) ? 'needed' : 'from_bar',
      }),
    );
    setPartySheet(false);
    tapHaptic();
    toast(`Added to ${title}`);
  };

  return (
    <Screen>
      <BackLink label="My Bar" />
      <BackWall style={[styles.stage]}>
        <View style={styles.photo}>
          {src ? (
            <BottlePhoto source={src} height={250} empty={isEmpty(level)} fallback={kindPhoto(item.category)}>
              {pack ? null : <LiquidVeil level={level} height={250} active={drag != null} />}
            </BottlePhoto>
          ) : (
            <Silhouette empty={isEmpty(level)} size={180} />
          )}
        </View>
        <View style={styles.gauge} accessible accessibilityLabel={pack ? `${left} of ${pack} left` : `${pct} left`}>
          <Text style={[styles.gaugePct, { color: statusColor }]}>{pct}</Text>
          <View style={styles.gaugeTrack}>
            <LiquidLine level={level} vertical thickness={12} length={178} />
          </View>
        </View>
        <ShelfStrip style={styles.shelf} />
      </BackWall>

      <View style={{ gap: 4 }}>
        <Text variant="title" accessibilityRole="header">{item.name}</Text>
        <Text variant="secondary">{[item.category, item.sizeMl ? `${item.sizeMl >= 1000 ? item.sizeMl / 1000 + ' L' : item.sizeMl + ' ml'}` : null].filter(Boolean).join(' · ')}</Text>
        <Text style={[styles.status, { color: statusColor }]}>{levelHeadline(level, pack)}</Text>
      </View>

      {pack ? (
        <View style={{ gap: 10 }}>
          <SectionTitle title="How many are left?" />
          <View style={styles.countRow}>
            <Stepper value={left} onChange={(v) => saveLevel(levelOf(v, pack))} min={0} max={pack} label="Cans or bottles left" suffix={`of ${pack}`} />
            <Button kind="secondary" label="New pack" onPress={() => saveLevel(1)} />
          </View>
          <Text variant="caption">Tap minus each time one is gone.</Text>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <SectionTitle title="How full is it?" />
          <LevelSegmented
            value={BUCKETS.find((b) => Math.abs(BUCKET_LEVEL[b] - level) < 0.001) ?? null}
            onChange={(b) => saveLevel(BUCKET_LEVEL[b])}
          />
          <Slider
            accessibilityLabel="Fine level"
            value={level}
            minimumValue={0}
            maximumValue={1}
            step={0.05}
            minimumTrackTintColor={statusColor}
            maximumTrackTintColor={colors.line}
            thumbTintColor={colors.cream}
            onValueChange={(v) => {
              if (Math.round(v * 20) !== Math.round(level * 20)) selectHaptic();
              setDrag(v);
            }}
            onSlidingComplete={(v) => saveLevel(v).then(() => setDrag(null))}
            style={{ height: 44 }}
          />
        </View>
      )}

      <Group>
        <InfoRow label="Bought at" value={item.boughtAtStore ?? 'Add'} onPress={() => setStoreSheet(true)} />
        {item.pricePaid != null ? <InfoRow label="Price paid" value={`$${item.pricePaid.toFixed(2)}`} /> : null}
        <InfoRow label="Added" value={shortDate(item.addedAt)} />
        <ToggleRow label="Include in Share my bar" value={item.visibleToFriends} onChange={(v) => mutate((db) => repo.updateBarItem(db, item.id, { visibleToFriends: v }))} last />
      </Group>

      <View style={{ gap: 10 }}>
        <SectionTitle title="Your rating" />
        <View style={{ flexDirection: 'row', gap: 4 }} accessibilityRole="adjustable" accessibilityLabel={`Rating, ${item.rating ?? 0} of 5 stars`}>
          {[1, 2, 3, 4, 5].map((n) => {
            const on = (item.rating ?? 0) >= n;
            return (
              <Press
                key={n}
                accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`}
                accessibilityState={{ selected: on }}
                onPress={() => {
                  selectHaptic();
                  mutate((db) => repo.updateBarItem(db, item.id, { rating: item.rating === n ? null : n }));
                }}
                style={styles.star}>
                <Icon name="star" size={28} color={on ? colors.brass : colors.dust} filled={on} strokeWidth={1.6} />
              </Press>
            );
          })}
        </View>
        <Field
          label="Tasting notes"
          value={notes}
          onChangeText={setNotes}
          onEndEditing={() => notes !== (item.notes ?? '') && mutate((db) => repo.updateBarItem(db, item.id, { notes: notes.trim() || null }))}
          placeholder="Smooth, dried fruit, a little spice"
          multiline
          style={{ minHeight: 88, textAlignVertical: 'top' }}
        />
      </View>

      <View style={{ gap: 10 }}>
        <Button
          label="Restock this bottle"
          onPress={async () => {
            track('restock_tapped', { where: 'bottle' });
            await mutate((db) => repo.addRestock(db, { barItemId: item.id, name: item.name, category: item.category }));
            router.push('/restock');
          }}
        />
        <Button label="Add to a party list" kind="secondary" onPress={() => (myParties.length ? setPartySheet(true) : router.push('/party/new'))} />
        <Button label="Delete bottle" kind="danger" icon="trash" onPress={remove} />
      </View>
      <View style={{ height: insets.bottom }} />

      <Sheet visible={storeSheet} onClose={() => setStoreSheet(false)} title="Where did you buy it?">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {STORES.map((s) => (
            <Chip
              key={s}
              label={s}
              selected={item.boughtAtStore === s}
              onPress={() => {
                mutate((db) => repo.updateBarItem(db, item.id, { boughtAtStore: s }));
                setStoreSheet(false);
              }}
            />
          ))}
        </View>
      </Sheet>

      <Sheet visible={partySheet} onClose={() => setPartySheet(false)} title="Add to which party?">
        {myParties.map((p) => (
          <InfoRow key={p.id} label={p.title} value={shortDate(p.dateTime)} onPress={() => addToParty(p.id, p.title)} />
        ))}
        <Button label="Plan a new party" kind="secondary" onPress={() => { setPartySheet(false); router.push('/party/new'); }} />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  countRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  stage: { marginHorizontal: -20, height: 300, justifyContent: 'flex-end', borderBottomWidth: 1, borderBottomColor: '#25191B' },
  photo: { height: 260, paddingHorizontal: 80, justifyContent: 'flex-end' },
  shelf: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  gauge: { position: 'absolute', right: 28, bottom: 40, alignItems: 'center', gap: 8 },
  gaugePct: { fontFamily: fonts.bold, fontSize: 13 },
  gaugeTrack: { padding: 1, borderRadius: 7, borderWidth: 1, borderColor: '#3E2226', backgroundColor: '#2A1C1F' },
  status: { fontFamily: fonts.bold, fontSize: 20, marginTop: 4 },
  star: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
