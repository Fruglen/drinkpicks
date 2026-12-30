import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View, type ScrollViewInstance, type TextInputInstance } from 'react-native';
import { ALL_CATEGORIES, PURCHASE_STORES, SIZES } from '@/data/catalog';
import { isWebPhoto } from '@/data/product-photos';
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
import { BottlePhotoScanner, forgetTempPhoto, pickLabelPhoto, type LabelShot } from '@/features/scan/BottlePhotoScanner';
import { lookupBarcode, OFF_ATTRIBUTION, stripPrice, teachBarcode } from '@/lib/barcode';
import { libraryBottles, LIBRARY_ATTRIBUTION, searchLibrary } from '@/lib/drink-library';
import { matchLabel, normalize, searchWords, type LabelCandidate } from '@/lib/label-match';
import { loadWorldDrinks, onWorldDrinksReady, sameBottleKey, searchWorld, WORLD_ATTRIBUTION, worldByBarcode, worldCandidates, worldDrinksReady, worldPhotoFor } from '@/lib/world-drinks';
import { supabase } from '@/lib/supabase';
import { bottleAddedFeel, warnHaptic } from '@/lib/feel';
import { BUCKET_LEVEL, isCountKind, levelOf, PACK_SIZES, type Bucket } from '@/lib/levels';
import { Stepper } from '@/design/components/Stepper';
import { useStore } from '@/state/store';
import { useQuery } from '@/state/useQuery';
import { track } from '@/lib/analytics';

type Picked = { name: string; category: string; catalogId: string | null; image: string | null };
/** One row in the list that appears while you type: our catalog first, then the bottle library, the world drinks library, then our online drinks table. */
type Suggestion = Picked & { key: string; sizeMl: number | null };

/** Bottles in our online drinks table (mostly beer, wine and imports) whose name has the typed words. */
async function searchOnline(q: string): Promise<Suggestion[]> {
  const sb = supabase();
  const words = normalize(q).split(' ').filter((w) => w.length >= 2).slice(0, 4);
  if (!sb || !words.length) return [];
  try {
    let req = sb.from('barcode_product').select('name,category,size_ml,image_url');
    // Words are a-z and 0-9 only (see normalize), so they are safe inside the filter.
    for (const w of words) req = req.ilike('name', `%${w}%`);
    const { data } = await req.limit(8);
    return ((data ?? []) as { name: string; category: string; size_ml: number | null; image_url: string | null }[]).map((r) => ({
      key: `online-${r.name}`, name: stripPrice(r.name) || r.name, category: r.category, catalogId: null, image: r.image_url, sizeMl: r.size_ml,
    }));
  } catch {
    return [];
  }
}
const sizeLabel = (ml: number) => (ml >= 1000 ? `${ml / 1000} L` : `${ml} ml`);

export default function AddBottle() {
  const params = useLocalSearchParams<{ name?: string; category?: string; scan?: string; voice?: string }>();
  const { mutate } = useStore();
  const [query, setQuery] = useState(params.name ?? '');
  const [picked, setPickedRaw] = useState<Picked | null>(params.name ? { name: params.name, category: params.category ?? 'Other', catalogId: null, image: null } : null);
  const [category, setCategory] = useState<string>(params.category ?? 'Whiskey');
  const [size, setSize] = useState<number | 'other'>(750);
  const [otherMl, setOtherMl] = useState('');
  const [store, setStore] = useState<string | null>(null);
  const [price, setPrice] = useState('');
  const [bucket, setBucket] = useState<Bucket>('full');
  // Beer, seltzer and cider: how many in the pack and how many are left.
  const [pack, setPack] = useState<number>(12);
  const [left, setLeft] = useState<number>(12);
  const counted = isCountKind(category);
  const choosePack = (n: number) => {
    setPack(n);
    setLeft(n);
  };
  // ?scan=photo opens the label camera straight away, ?scan=1 the barcode camera (both from the Scan tab).
  const [snapping, setSnapping] = useState(false);
  const [scanning, setScanning] = useState(false);
  useEffect(() => {
    // Open the camera once this screen has slid in. iOS can drop a full-screen camera that opens mid-animation.
    if (params.scan !== 'photo' && params.scan !== '1') return;
    const t = setTimeout(() => (params.scan === 'photo' ? setSnapping(true) : setScanning(true)), 350);
    return () => clearTimeout(t);
  }, [params.scan]);
  // What to open once the photo camera has closed.
  const afterSnap = useRef<'pick' | 'barcode' | null>(null);
  const [looking, setLooking] = useState(false);
  const [scanNote, setScanNote] = useState<string | null>(null);
  const [via, setVia] = useState<'photo' | 'scan' | null>(null);
  const [candidates, setCandidates] = useState<LabelCandidate[]>([]);
  // The last label photo. It is only read to find which bottle it is, then deleted: it is never kept
  // or shown as the bottle (the bar shows the brand's own bottle).
  const [, setShotState] = useState<LabelShot | null>(null);
  const shotRef = useRef<LabelShot | null>(null);
  const setShot = (next: LabelShot | null) => {
    if (shotRef.current && shotRef.current.uri !== next?.uri) forgetTempPhoto(shotRef.current.uri);
    shotRef.current = next;
    setShotState(next);
  };
  useEffect(() => () => forgetTempPhoto(shotRef.current?.uri), []);

  // A barcode we could not find. Once they pick or type the bottle, we remember it for the next person.
  const [missedCode, setMissedCode] = useState<string | null>(null);
  const searchBox = useRef<TextInputInstance>(null);
  const scroller = useRef<ScrollViewInstance>(null);
  const searchY = useRef(0);
  /** Lift the search box to the top so results show above the keyboard. */
  const liftSearch = () => setTimeout(() => scroller.current?.scrollTo({ y: Math.max(0, searchY.current - 12), animated: true }), 250);

  const results = useQuery((db) => (query.trim().length >= 1 ? repo.searchCatalog(db, query, 6) : Promise.resolve([] as CatalogBottle[])), [query]);
  const [online, setOnline] = useState<{ q: string; rows: Suggestion[] }>({ q: '', rows: [] });
  // The world drinks library loads in the background the first time this screen opens.
  const [worldReady, setWorldReady] = useState(worldDrinksReady());
  useEffect(() => {
    if (worldReady) return;
    const stop = onWorldDrinksReady(() => setWorldReady(true));
    loadWorldDrinks().then((ok) => ok && setWorldReady(true));
    return stop;
  }, [worldReady]);
  useEffect(() => {
    const q = query.trim();
    if (q.length < 3 || picked) return;
    let live = true;
    const t = setTimeout(() => {
      searchOnline(q).then((rows) => {
        if (live) setOnline({ q, rows });
      });
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [query, picked]);
  const suggestions = useMemo(() => {
    const q = query.trim();
    if (!q) return [] as Suggestion[];
    const seen = new Map<string, Suggestion>();
    const out: Suggestion[] = [];
    // "Tito's", "Titos Vodka" and "Tito's Handmade Vodka" are one bottle: show it once.
    // If the first match has no photo and a later source has a real one, the row gets that photo.
    const push = (s: Suggestion) => {
      const k = sameBottleKey(s.name);
      if (!k) return;
      const first = seen.get(k);
      if (first) {
        if (!first.image && s.image) first.image = s.image;
        return;
      }
      const row = { ...s };
      seen.set(k, row);
      out.push(row);
    };
    for (const r of results ?? []) push({ key: r.id, name: r.name, category: r.category, catalogId: r.id, image: r.image, sizeMl: r.defaultSizeMl });
    for (const b of searchLibrary(q, 10)) push({ key: `lib-${b.name}`, name: b.name, category: b.category, catalogId: null, image: null, sizeMl: b.sizeMl });
    for (const w of searchWorld(q, 10)) push({ key: `world-${w.name}`, name: w.name, category: w.category, catalogId: null, image: w.imageUrl, sizeMl: w.sizeMl });
    if (online.q === q) for (const r of online.rows) push(r);
    return out.slice(0, 12);
    // worldReady: search again once the world library has loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, results, online, worldReady]);
  const exact = suggestions.some((r) => normalize(r.name) === normalize(query));

  const setPicked = (p: Picked | null) => {
    setPickedRaw(p);
    if (p?.category) setCategory(p.category);
  };

  const applySize = (ml: number | null) => {
    if (ml && (SIZES as readonly number[]).includes(ml)) setSize(ml);
    else if (ml) {
      setSize('other');
      setOtherMl(String(ml));
    }
  };

  const pickCandidate = (c: LabelCandidate, sizeFromLabel: number | null) => {
    setCandidates([]);
    setQuery(c.name);
    setPicked({ name: c.name, category: c.category, catalogId: c.catalogId, image: c.image });
    applySize(sizeFromLabel ?? c.sizeMl);
    setVia('photo');
    setScanNote(`Found ${c.name}. Check it, then add it.`);
  };

  // The phone read the label. Match the words against our drinks.
  const onShot = async (photo: LabelShot | null) => {
    setShot(photo);
    setSnapping(false);
    await matchWords(photo?.lines ?? [], 'photo');
  };

  // Words from a label photo, or the bottle name someone told Siri.
  const matchWords = async (lines: string[], from: 'photo' | 'voice') => {
    setMissedCode(null);
    setScanNote(null);
    setCandidates([]);
    if (!lines.length) {
      warnHaptic();
      setScanNote("We couldn't read that label. Try again closer up, or type the name below.");
      return;
    }
    setLooking(true);
    const db = useStore.getState().db!;
    const catalog = (await repo.searchCatalog(db, '', 500)).map((c) => ({ name: c.name, brand: c.brand, category: c.category, sizeMl: c.defaultSizeMl, image: c.image, catalogId: c.id }));
    // Our catalog (with photos) plus the drinks library, so flavors and less common bottles are found too.
    const library = libraryBottles().map((b) => ({ name: b.name, brand: b.brand, category: b.category, sizeMl: b.sizeMl, image: null, catalogId: null }));
    // The world library: only drinks that share a word with the label, so the match stays fast.
    await loadWorldDrinks();
    const world = worldCandidates(searchWords(lines, 8)).map((w) => ({ name: w.name, brand: w.brand, category: w.category, sizeMl: w.sizeMl, image: w.imageUrl, catalogId: null }));
    const m = await matchLabel(lines, [...catalog, ...library, ...world]);
    setLooking(false);
    track('bottle_scanned', { found: m.candidates.length > 0, from });
    const [top, next] = m.candidates;
    if (top && (!next || top.score - next.score >= 1)) {
      pickCandidate(top, m.sizeMl);
      return;
    }
    if (m.candidates.length) {
      setPicked(null);
      setQuery('');
      setCandidates(m.candidates);
      setScanNote('Which one is it?');
      return;
    }
    warnHaptic();
    setPicked(null);
    if (from === 'voice') {
      // Keep what they said, so it can be fixed or added as it is.
      setQuery(lines[0]);
      setScanNote("We don't know that bottle yet. Check the name below.");
      return;
    }
    setQuery(m.guess);
    if (m.category !== 'Other') setCategory(m.category);
    applySize(m.sizeMl);
    setScanNote(m.guess ? 'We read the label but don\'t know this bottle yet. Check the name below.' : "We couldn't read that label. Type the name below.");
  };

  // "Add a bottle to Drinkpicks" with Siri opens this screen with ?voice=<what they said>.
  const heard = useRef<string | null>(null);
  useEffect(() => {
    const said = String(params.voice ?? '').trim().slice(0, 80);
    if (!said || heard.current === said) return;
    heard.current = said;
    void matchWords([said], 'voice');
    // Only when a new name arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.voice]);

  const onCode = async (code: string) => {
    setScanning(false);
    setMissedCode(null);
    setShot(null);
    setLooking(true);
    setScanNote(null);
    setCandidates([]);
    const db = useStore.getState().db!;
    const local = await repo.catalogByBarcode(db, code);
    // Then the world drinks library on the phone (works offline), then the network.
    await loadWorldDrinks();
    const world = local ? null : worldByBarcode(code);
    const hit = local
      ? { name: local.name, category: local.category, sizeMl: local.defaultSizeMl, catalogId: local.id, image: local.image }
      : world
        ? { name: world.name, category: world.category, sizeMl: world.sizeMl, catalogId: null, image: world.imageUrl, from: 'world' as const }
        : await lookupBarcode(code).then((h) => (h ? { ...h, catalogId: null, image: h.imageUrl ?? null } : null));
    setLooking(false);
    track('bottle_scanned', { found: !!hit, from: local ? 'catalog' : hit && 'from' in hit && hit.from ? hit.from : 'none' });
    if (!hit) {
      warnHaptic();
      setMissedCode(code);
      setPicked(null);
      setQuery('');
      setScanNote("We don't know this barcode yet. Search for the bottle below. We'll remember it, so the next scan finds it.");
      setTimeout(() => searchBox.current?.focus(), 350);
      return;
    }
    setMissedCode(null);
    setQuery(hit.name);
    setPicked({ name: hit.name, category: hit.category, catalogId: hit.catalogId, image: hit.image });
    applySize(hit.sizeMl);
    setVia('scan');
    setScanNote(`Found ${hit.name}. Check it, then add it.`);
  };

  const name = (picked?.name ?? query).trim();
  const sizeMl = size === 'other' ? parseInt(otherMl, 10) || null : size;
  const priceNum = price ? parseFloat(price.replace(/[^0-9.]/g, '')) : null;
  const canAdd = name.length > 1;

  const add = async () => {
    if (!canAdd) return;
    // The product photo of the matched bottle, for lists. Their own label photo is never kept (the 3D bar
    // shows the brand's own bottle). A name they typed still gets the product photo if the world library has one.
    const imageUri = picked?.image ?? worldPhotoFor(name) ?? null;
    const item = await mutate((db) =>
      repo.addBarItem(db, {
        name, category, catalogId: picked?.catalogId ?? null, sizeMl: counted ? null : sizeMl, packSize: counted ? pack : null,
        level: counted ? levelOf(left, pack) : BUCKET_LEVEL[bucket], boughtAtStore: store,
        pricePaid: priceNum != null && Number.isFinite(priceNum) ? priceNum : null, imageUri,
      }),
    );
    track('bottle_added', { via: via && picked?.name === name ? via : picked?.catalogId ? 'search' : 'typed', taught: !!missedCode });
    // The barcode they scanned was unknown: remember this bottle for it, so the next scan finds it.
    if (missedCode) teachBarcode(missedCode, { name, category, sizeMl: counted ? null : sizeMl });
    bottleAddedFeel();
    toast(`${item.name} is on your shelf`);
    router.back();
  };

  const categoryChips = useMemo(() => ALL_CATEGORIES.filter((c) => c !== 'Other' || category === 'Other'), [category]);

  return (
    <Screen scrollRef={scroller} footer={<Button label="Add to My Bar" onPress={add} disabled={!canAdd} accessibilityHint={canAdd ? undefined : 'Search or type a bottle name first'} />}>
      <BackLink label="My Bar" />
      <Text variant="title" accessibilityRole="header">Add a bottle</Text>

      <Press onPress={() => setSnapping(true)} accessibilityLabel="Snap the bottle" accessibilityHint="Opens the camera. Take a photo of the front label" style={styles.scan}>
        {looking ? <ActivityIndicator color={colors.brass} /> : <Icon name="camera" size={34} color={colors.brass} strokeWidth={1.8} />}
        <Text style={styles.scanTitle}>{looking ? 'Looking it up…' : 'Snap the bottle'}</Text>
        <Text style={styles.scanSub}>Take a photo of the front label</Text>
      </Press>
      <Press onPress={() => setScanning(true)} accessibilityLabel="Scan the barcode" accessibilityHint="Opens the camera" style={styles.barcodeLink}>
        <Icon name="barcode" size={18} color={colors.champagne} />
        <Text style={styles.barcodeText}>Scan the barcode instead</Text>
      </Press>
      {scanNote ? <Text variant="bodySm" style={{ color: colors.champagne }} accessibilityLiveRegion="polite">{scanNote}</Text> : null}
      {(scanNote && via === 'scan') || isWebPhoto(picked?.image) ? <Text variant="caption">{OFF_ATTRIBUTION}</Text> : null}

      {candidates.length ? (
        <View style={{ gap: 8 }}>
          {candidates.map((c) => (
            <ResultRow key={`${c.name}-${c.catalogId ?? 'db'}`} name={c.name} kind={c.category} image={c.image} onPress={() => pickCandidate(c, null)} />
          ))}
        </View>
      ) : null}

      <View onLayout={(e) => { searchY.current = e.nativeEvent.layout.y; }}>
      <Field
        label="Or search"
        onFocus={liftSearch}
        value={query}
        onChangeText={(t) => {
          setQuery(t);
          if (picked && t !== picked.name) setPicked(null);
        }}
        placeholder="Start typing a bottle, like Jack Daniel's"
        inputRef={searchBox as never}
        autoCorrect={false}
        returnKeyType="search"
        clearButtonMode="while-editing"
      />
      </View>

      {query.trim().length >= 1 && !picked ? (
        <View style={{ gap: 8 }}>
          {suggestions.map((r) => (
            <ResultRow
              key={r.key}
              name={r.name}
              kind={r.category}
              image={r.image}
              onPress={() => {
                setPicked({ name: r.name, category: r.category, catalogId: r.catalogId, image: r.image });
                applySize(r.sizeMl);
              }}
            />
          ))}
          {query.trim().length >= 2 && !exact ? (
            <ResultRow name={`Add “${query.trim()}”`} kind="Type it in yourself" onPress={() => setPicked({ name: query.trim(), category, catalogId: null, image: null })} manual />
          ) : null}
          {suggestions.some((r) => r.key.startsWith('world-')) ? <Text variant="caption">{WORLD_ATTRIBUTION}</Text> : suggestions.some((r) => r.key.startsWith('lib-')) ? <Text variant="caption">{LIBRARY_ATTRIBUTION}</Text> : null}
        </View>
      ) : null}

      {picked ? <ResultRow name={picked.name} kind={category} image={picked.image} selected onPress={() => setPicked(null)} /> : null}

      {picked && !picked.catalogId ? (
        <Section label="Kind">
          {categoryChips.map((c) => <Chip key={c} label={c} selected={category === c} onPress={() => setCategory(c)} />)}
        </Section>
      ) : null}

      {counted ? (
        <>
          <Section label="Pack">
            {PACK_SIZES.map((n) => <Chip key={n} label={n === 1 ? 'Single' : `${n}-pack`} selected={pack === n} onPress={() => choosePack(n)} />)}
          </Section>
          {pack > 1 ? (
            <View style={styles.leftRow}>
              <Text style={styles.label}>How many are left?</Text>
              <Stepper value={left} onChange={setLeft} min={0} max={pack} label="Cans or bottles left" suffix={`of ${pack}`} />
            </View>
          ) : null}
        </>
      ) : (
        <>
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
        </>
      )}

      <Section label="Where did you buy it?">
        {PURCHASE_STORES.map((s) => <Chip key={s} label={s} selected={store === s} onPress={() => setStore(store === s ? null : s)} />)}
      </Section>

      <Field label="Price paid (optional)" value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="$0.00" hint="Only you see this. It helps with bar value later." />

      <BottlePhotoScanner
        visible={snapping}
        onClose={() => setSnapping(false)}
        onShot={onShot}
        onBarcode={() => {
          // iOS can't show the next screen until this one has fully closed: onClosed opens it.
          afterSnap.current = 'barcode';
          setSnapping(false);
        }}
        onPick={() => {
          afterSnap.current = 'pick';
          setSnapping(false);
        }}
        onClosed={async () => {
          const next = afterSnap.current;
          afterSnap.current = null;
          if (next === 'barcode') setScanning(true);
          if (next === 'pick') {
            const picked = await pickLabelPhoto(() => setLooking(true)).catch(() => null);
            setLooking(false);
            if (picked) onShot(picked);
          }
        }}
      />
      <BarcodeScanner
        visible={scanning}
        onClose={() => setScanning(false)}
        onCode={onCode}
        onTypeName={() => {
          setScanning(false);
          setTimeout(() => searchBox.current?.focus(), 450);
        }}
      />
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
        <BottleThumb imageUri={image} name={name} w={44} h={60} />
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
  leftRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  scan: { height: 150, borderRadius: 18, borderWidth: 2, borderStyle: 'dashed', borderColor: '#64494C', backgroundColor: '#1B1214', alignItems: 'center', justifyContent: 'center', gap: 10 },
  scanTitle: { fontFamily: fonts.bold, fontSize: 17, color: colors.cream },
  scanSub: { fontFamily: fonts.regular, fontSize: 13, color: colors.champagne },
  barcodeLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 44, alignSelf: 'center', paddingHorizontal: 12 },
  barcodeText: { fontFamily: fonts.semibold, fontSize: 14, color: colors.champagne },
  label: { fontFamily: fonts.semibold, fontSize: 14, color: colors.cream },
  result: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8, paddingLeft: 8, paddingRight: 14, borderRadius: 14, borderWidth: 1.5, borderColor: colors.raised, backgroundColor: colors.surface },
  manualIcon: { width: 44, height: 60, borderRadius: 10, backgroundColor: colors.backWall, alignItems: 'center', justifyContent: 'center' },
  selected: { fontFamily: fonts.bold, fontSize: 13, color: colors.brass },
});
