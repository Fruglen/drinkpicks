// My Bar as a real 3D back bar (Glen, December 6 and 9): every bottle is its real bottle, built in
// 3D from its real photo, so its own shape and label show. Nothing is drawn: a photo that cannot
// be cut out stands as the photo, and a bottle with no photo yet asks for one. The priciest kinds
// go on the top shelves, with no prices anywhere. The drawing runs in a WebView (WebGL on Metal);
// each bottle has a native button over it, so taps and VoiceOver work as before. If 3D cannot
// draw, onFail shows the list.
import { type ComponentType, type MutableRefObject, type Ref, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, PixelRatio, StyleSheet, View } from 'react-native';
import { WebView as RNWebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';
import { Press } from '@/design/components/Press';
import { Text } from '@/design/components/Text';
import { colors } from '@/design/tokens';
import { fonts } from '@/design/typography';
import { bottlePhoto } from '@/data/images';
import { bottleA11yLabel, leftOf } from '@/lib/levels';
import { photoData, photoId } from './photos';
import { barAspect, perShelf, shelvesFor, showsPercent, slotsFor, type ShelfBottle, type Slot } from './plan';
import { BAR3D_HTML } from './web-bundle';

// The package types WebView as a plain function component; at run time it takes a ref with these.
type WebHandle = { injectJavaScript(js: string): void; reload(): void };
const WebView = RNWebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebHandle> }>;

/** Most shelves drawn by one view; taller bars stack views (keeps each drawing small enough). */
const SHELVES_PER_VIEW = 5;

/** Gets a picture of the bar as drawn (a JPEG data URL), for sharing. */
export type BarSnapshot = () => Promise<string | null>;

type Props = { bottles: readonly ShelfBottle[]; width: number; onOpen: (id: string) => void; onFail?: () => void; snapshotRef?: MutableRefObject<BarSnapshot | null> };

export function BarShelf3D({ bottles, width, onOpen, onFail, snapshotRef }: Props) {
  const per = perShelf(width);
  const shelves = useMemo(() => shelvesFor(slotsFor(bottles), per), [bottles, per]);
  const views = useMemo(() => {
    const out: Slot[][][] = [];
    for (let i = 0; i < shelves.length; i += SHELVES_PER_VIEW) out.push(shelves.slice(i, i + SHELVES_PER_VIEW));
    return out;
  }, [shelves]);
  return (
    // Edge to edge, like the flat shelf (the screen has 20 pt gutters).
    <View style={{ width, marginHorizontal: -20 }}>
      {views.map((v, i) => (
        <ShelfView key={i} shelves={v} per={per} width={width} onOpen={onOpen} onFail={onFail} snapshotRef={i === 0 ? snapshotRef : undefined} />
      ))}
    </View>
  );
}

type Spot = { key: string; x: number; top: number; base: number; kind: 'bottle' | 'card' | 'empty' };

/** Each bottle's real photo address: the person's own photo, or the product photo of that bottle. */
function photoUris(shelves: Slot[][]): Map<string, string> {
  const out = new Map<string, string>();
  for (const s of shelves.flat()) {
    const p = bottlePhoto(s.front.imageUri, s.front.name);
    if (p) out.set(s.key, p.uri);
  }
  return out;
}

function ShelfView({ shelves, per, width, onOpen, onFail, snapshotRef }: { shelves: Slot[][]; per: number; width: number; onOpen: (id: string) => void; onFail?: () => void; snapshotRef?: MutableRefObject<BarSnapshot | null> }) {
  const height = Math.round(width / barAspect(per, shelves.length));
  const web = useRef<WebHandle>(null);
  const [ready, setReady] = useState(false);
  const [spots, setSpots] = useState<Spot[] | null>(null);
  // Photo id per slot, once its photo is loaded (null: no photo). Null until the first pass is done.
  const [photos, setPhotos] = useState<Record<string, string | null> | null>(null);
  const uris = useMemo(() => photoUris(shelves), [shelves]);
  const given = useRef(new Set<string>());
  const snapWait = useRef<((d: string | null) => void) | null>(null);
  const drawnRef = useRef(false);

  // Load every photo (from the cache after the first time). Draw once they are in, or after 5 s
  // with what has arrived, then again as late ones come in.
  useEffect(() => {
    let live = true;
    const out: Record<string, string | null> = {};
    for (const s of shelves.flat()) out[s.key] = null;
    const jobs = [...uris].map(async ([key, uri]) => {
      const data = await photoData(uri);
      if (!live || !data) return;
      const id = photoId(uri);
      if (!given.current.has(id) && web.current && ready) {
        web.current.injectJavaScript(`window.addPhoto(${JSON.stringify(id)}, ${JSON.stringify(data)}); true;`);
        given.current.add(id);
      }
      if (given.current.has(id)) out[key] = id;
    });
    const all = Promise.all(jobs);
    const first = Promise.race([all, new Promise((r) => setTimeout(r, 5000))]);
    if (ready) {
      first.then(() => live && setPhotos({ ...out }));
      all.then(() => live && setPhotos({ ...out }));
    }
    return () => {
      live = false;
    };
    // `ready`: photos are handed over only once the page is loaded.
  }, [uris, shelves, ready]);

  const payload = useMemo(() => (photos ? JSON.stringify({ shelves, per, width, height, dpr: Math.min(3, PixelRatio.get()), photos }) : ''), [shelves, per, width, height, photos]);
  const sent = useRef('');
  const draw = useCallback(() => {
    if (!web.current || !payload || sent.current === payload) return;
    sent.current = payload;
    web.current.injectJavaScript(`window.drawBar(${payload}); true;`);
  }, [payload]);

  useEffect(() => {
    if (!snapshotRef) return;
    snapshotRef.current = async () => {
      // Wait (up to 8 s) for the bar to be drawn with its photos.
      for (let i = 0; i < 40 && !drawnRef.current; i++) await new Promise((r) => setTimeout(r, 200));
      if (!web.current || !drawnRef.current) return null;
      return new Promise<string | null>((resolve) => {
        snapWait.current = resolve;
        web.current!.injectJavaScript('window.snapshot(); true;');
        setTimeout(() => {
          if (snapWait.current === resolve) {
            snapWait.current = null;
            resolve(null);
          }
        }, 4000);
      });
    };
    return () => {
      snapshotRef.current = null;
    };
  }, [snapshotRef]);
  // Redraw when the bottles change, once the page is loaded.
  useEffect(() => {
    if (ready) draw();
  }, [ready, draw]);
  const bySlot = useMemo(() => new Map(shelves.flat().map((s) => [s.key, s])), [shelves]);

  const onMessage = (e: WebViewMessageEvent) => {
    try {
      const m = JSON.parse(e.nativeEvent.data) as { type: 'drawn'; spots: Spot[] } | { type: 'failed'; message: string } | { type: 'snapshot'; data: string };
      if (m.type === 'drawn') {
        setSpots(m.spots);
        drawnRef.current = true;
      }
      else if (m.type === 'snapshot') {
        snapWait.current?.(m.data || null);
        snapWait.current = null;
      } else onFail?.();
    } catch {
      onFail?.();
    }
  };

  return (
    <View style={{ width, height, backgroundColor: '#1a0f0b' }}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <WebView
          ref={web}
          source={{ html: BAR3D_HTML }}
          originWhitelist={['about:blank']}
          style={{ backgroundColor: '#1a0f0b' }}
          scrollEnabled={false}
          bounces={false}
          javaScriptEnabled
          onLoadEnd={() => setReady(true)}
          onMessage={onMessage}
          onContentProcessDidTerminate={() => {
            sent.current = '';
            given.current.clear();
            setReady(false);
            web.current?.reload();
          }}
          onError={() => onFail?.()}
        />
      </View>
      {/* The first drawing can take a moment; show that something is coming. */}
      {spots ? null : (
        <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
          <ActivityIndicator color={colors.brass} accessibilityLabel="Setting up your bar" />
        </View>
      )}
      {(spots ?? []).map((p) => {
        const slot = bySlot.get(p.key);
        return slot ? <BottleSpot key={p.key} spot={p} slot={slot} w={(width / per) * 0.86} onOpen={onOpen} /> : null;
      })}
    </View>
  );
}

function BottleSpot({ spot, slot, w, onOpen }: { spot: Spot; slot: Slot; w: number; onOpen: (id: string) => void }) {
  const b = slot.front;
  const chip = [slot.count > 1 && !slot.pack ? `×${slot.count}` : '', slot.pack ? `${leftOf(b.level, b.packSize ?? 0)} left` : '', showsPercent(slot) ? `${Math.round(slot.level * 100)}%` : '']
    .filter(Boolean)
    .join(' · ');
  const label = `${bottleA11yLabel(b.name, b.category, b.level, b.packSize)}${slot.count > 1 ? `. You have ${slot.count}` : ''}${spot.kind === 'empty' ? '. No photo yet' : ''}`;
  return (
    <>
      <Press
        onPress={() => onOpen(b.id)}
        accessibilityLabel={label}
        accessibilityHint={spot.kind === 'empty' ? 'Opens the bottle, where you can add a photo' : 'Opens the bottle'}
        style={{ position: 'absolute', left: spot.x - w / 2, top: spot.top, width: w, height: Math.max(44, spot.base - spot.top) }}
      >
        <View style={{ flex: 1 }} />
      </Press>
      {chip ? (
        <View pointerEvents="none" style={[styles.chip, { top: spot.base + 6, left: spot.x - 50 }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Text style={styles.chipText} numberOfLines={1}>
            {chip}
          </Text>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  chip: { position: 'absolute', width: 100, alignItems: 'center' },
  chipText: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    color: '#F1E3C4',
    backgroundColor: 'rgba(20,12,10,0.85)',
    borderColor: colors.brass,
    borderWidth: 1,
    borderRadius: 9,
    overflow: 'hidden',
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
});
