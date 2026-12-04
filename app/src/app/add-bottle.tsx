import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { ALL_CATEGORIES, PURCHASE_STORES, SIZES } from '@/data/catalog';
import * as repo from '@/data/repos';
import type { CatalogBottle } from '@/data/types';
import { BottleThumb } from '@/design/components/Bottle';
import { Button } from '@/design/components/Button';
import { Chip } from '@/design/components/Chip';
import { Field } from '@/design/components/Field';
import { Icon } from '@/design/components/Icon';
import { Press } from '@/design/components/Press';
import { BackLink, Screen } from '@/design/components/Screen';
import { LevelSegmented } from '@/design/components/Segmented';
import { Text } from '@/design/components/Text';
import { toast } from '@/design/components/Toast';
import { colors } from '@/design/tokens';
import { fonts } from '@/design/typography';
import { BarcodeScanner } from '@/features/scan/BarcodeScanner';
import { lookupBarcode, OFF_ATTRIBUTION } from '@/lib/barcode';
import { bottleAddedFeel, warnHaptic } from '@/lib/feel';
import { BUCKET_LEVEL, type Bucket } from '@/lib/levels';
import { useStore } from '@/state/store';
import { useQuery } from '@/state/useQuery';
import { track } from '@/lib/analytics';

type Picked = { name: string; category: string; catalogId: string | null; image: string | null };
const sizeLabel = (ml: number) => (ml >= 1000 ? `${ml / 1000} L` : `${ml} ml`);

export default function AddBottle() {
  const params = useLocalSearchParams<{ name?: string; category?: string; scan?: string }>();
  const { mutate } = useStore();
  const [query, setQuery] = useState(params.name ?? '');
  const [picked, setPickedRaw] = useState<Picked | null>(params.name ? { name: params.name, category: params.category ?? 'Other', catalogId: null, image: null } : null);
  const [category, setCategory] = useState<string>(params.category ?? 'Whiskey');
  const [size, setSize] = useState<number | 'other'>(750);
  const [otherMl, setOtherMl] = useState('');
  const [store, setStore] = useState<string | null>(null);
  const [price, setPrice] = useState('');
  const [bucket, setBucket] = useState<Bucket>('full');
  // ?scan=1 (from the Scan tab) opens the camera straight away.
  const [scanning, setScanning] = useState(params.scan === '1');
  const [looking, setLooking] = useState(false);
  const [scanNote, setScanNote] = useState<string | null>(null);

  const results = useQuery((db) => (query.trim().length >= 2 ? repo.searchCatalog(db, query, 8) : Promise.resolve([] as CatalogBottle[])), [query]) ?? [];
  const exact = results.some((r) => r.name.toLowerCase() === query.trim().toLowerCase());

  const setPicked = (p: Picked | null) => {
    setPickedRaw(p);
    if (p?.category) setCategory(p.category);
  };

  const onCode = async (code: string) => {
    setScanning(false);
    setLooking(true);
    setScanNote(null);
    const db = useStore.getState().db!;
    const local = await repo.catalogByBarcode(db, code);
    const hit = local ? { name: local.name, category: local.category, sizeMl: local.defaultSizeMl, catalogId: local.id, image: local.image } : await lookupBarcode(code).then((h) => (h ? { ...h, catalogId: null, image: null } : null));
    setLooking(false);
    track('bottle_scanned', { found: !!hit, from: local ? 'catalog' : hit && 'from' in hit && hit.from ? hit.from : 'none' });
    if (!hit) {
      warnHaptic();
      setScanNote("We couldn't find that barcode. Type the name below.");
      return;
    }
    setQuery(hit.name);
    setPicked({ name: hit.name, category: hit.category, catalogId: hit.catalogId, image: hit.image });
    if (hit.sizeMl && (SIZES as readonly number[]).includes(hit.sizeMl)) setSize(hit.sizeMl);
    else if (hit.sizeMl) {
      setSize('other');
      setOtherMl(String(hit.sizeMl));
    }
    setScanNote(`Found ${hit.name}. Check it, then add it.`);
  };

  const name = (picked?.name ?? query).trim();
  const sizeMl = size === 'other' ? parseInt(otherMl, 10) || null : size;
  const priceNum = price ? parseFloat(price.replace(/[^0-9.]/g, '')) : null;
  const canAdd = name.length > 1;

  const add = async () => {
    if (!canAdd) return;
    const item = await mutate((db) =>
      repo.addBarItem(db, {
        name, category, catalogId: picked?.catalogId ?? null, sizeMl, level: BUCKET_LEVEL[bucket], boughtAtStore: store,
        pricePaid: priceNum != null && Number.isFinite(priceNum) ? priceNum : null, imageUri: picked?.image ?? null,
      }),
    );
    track('bottle_added', { via: scanNote?.startsWith('Found') ? 'scan' : picked?.catalogId ? 'search' : 'typed' });
    bottleAddedFeel();
    toast(`${item.name} is on your shelf`);
    router.back();
  };

  const categoryChips = useMemo(() => ALL_CATEGORIES.filter((c) => c !== 'Other' || category === 'Other'), [category]);

  return (
    <Screen footer={<Button label="Add to My Bar" onPress={add} disabled={!canAdd} accessibilityHint={canAdd ? undefined : 'Search or type a bottle name first'} />}>
      <BackLink label="My Bar" />
      <Text variant="title" accessibilityRole="header">Add a bottle</Text>

      <Press onPress={() => setScanning(true)} accessibilityLabel="Scan the barcode" accessibilityHint="Opens the camera" style={styles.scan}>
        {looking ? <ActivityIndicator color={colors.brass} /> : <Icon name="barcode" size={34} color={colors.brass} strokeWidth={1.8} />}
        <Text style={styles.scanTitle}>{looking ? 'Looking it up…' : 'Scan the barcode'}</Text>
        <Text style={styles.scanSub}>Point the camera at the barcode on the bottle</Text>
      </Press>
      {scanNote ? <Text variant="bodySm" style={{ color: colors.champagne }} accessibilityLiveRegion="polite">{scanNote}</Text> : null}
      {scanNote ? <Text variant="caption">{OFF_ATTRIBUTION}</Text> : null}

      <Field
        label="Or search"
        value={query}
        onChangeText={(t) => {
          setQuery(t);
          if (picked && t !== picked.name) setPicked(null);
        }}
        placeholder="Rémy Martin"
        autoCorrect={false}
        returnKeyType="search"
        clearButtonMode="while-editing"
      />

      {query.trim().length >= 2 && !picked ? (
        <View style={{ gap: 8 }}>
          {results.map((r) => (
            <ResultRow key={r.id} name={r.name} kind={r.category} image={r.image} onPress={() => setPicked({ name: r.name, category: r.category, catalogId: r.id, image: r.image })} />
          ))}
          {!exact ? (
            <ResultRow name={`Add “${query.trim()}”`} kind="Type it in yourself" onPress={() => setPicked({ name: query.trim(), category, catalogId: null, image: null })} manual />
          ) : null}
        </View>
      ) : null}

      {picked ? <ResultRow name={picked.name} kind={category} image={picked.image} selected onPress={() => setPicked(null)} /> : null}

      {picked && !picked.catalogId ? (
        <Section label="Kind">
          {categoryChips.map((c) => <Chip key={c} label={c} selected={category === c} onPress={() => setCategory(c)} />)}
        </Section>
      ) : null}

      <Section label="How full is it?">
        <View style={{ flex: 1 }}>
          <LevelSegmented value={bucket} onChange={setBucket} compact />
        </View>
      </Section>

      <Section label="Size">
        {SIZES.map((s) => <Chip key={s} label={sizeLabel(s)} selected={size === s} onPress={() => setSize(s)} />)}
        <Chip label="Other" selected={size === 'other'} onPress={() => setSize('other')} />
      </Section>
      {size === 'other' ? <Field label="Size in ml" value={otherMl} onChangeText={setOtherMl} keyboardType="number-pad" placeholder="375" /> : null}

      <Section label="Where did you buy it?">
        {PURCHASE_STORES.map((s) => <Chip key={s} label={s} selected={store === s} onPress={() => setStore(store === s ? null : s)} />)}
      </Section>

      <Field label="Price paid (optional)" value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="$0.00" hint="Only you see this. It helps with bar value later." />

      <BarcodeScanner visible={scanning} onClose={() => setScanning(false)} onCode={onCode} />
    </Screen>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.label}>{label}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>
    </View>
  );
}

function ResultRow({ name, kind, image, onPress, selected, manual }: { name: string; kind: string; image?: string | null; onPress: () => void; selected?: boolean; manual?: boolean }) {
  return (
    <Press onPress={onPress} accessibilityLabel={`${name}, ${kind}${selected ? ', selected. Tap to change' : ''}`} accessibilityState={{ selected: !!selected }} style={[styles.result, selected && { borderColor: colors.brass }]}>
      {manual ? (
        <View style={styles.manualIcon}><Icon name="edit" size={20} color={colors.brass} /></View>
      ) : (
        <BottleThumb imageUri={image} category={kind} w={44} h={60} />
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="h3" style={{ fontSize: 15 }}>{name}</Text>
        <Text variant="caption" style={{ color: colors.mist }}>{kind}</Text>
      </View>
      {selected ? <Text style={styles.selected}>Selected</Text> : null}
    </Press>
  );
}

const styles = StyleSheet.create({
  scan: { height: 150, borderRadius: 18, borderWidth: 2, borderStyle: 'dashed', borderColor: '#64494C', backgroundColor: '#1B1214', alignItems: 'center', justifyContent: 'center', gap: 10 },
  scanTitle: { fontFamily: fonts.bold, fontSize: 17, color: colors.cream },
  scanSub: { fontFamily: fonts.regular, fontSize: 13, color: colors.champagne },
  label: { fontFamily: fonts.semibold, fontSize: 14, color: colors.cream },
  result: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8, paddingLeft: 8, paddingRight: 14, borderRadius: 14, borderWidth: 1.5, borderColor: colors.raised, backgroundColor: colors.surface },
  manualIcon: { width: 44, height: 60, borderRadius: 10, backgroundColor: colors.backWall, alignItems: 'center', justifyContent: 'center' },
  selected: { fontFamily: fonts.bold, fontSize: 13, color: colors.brass },
});
