// My Bar as a real 3D back bar (Glen, December 6 and 9): every bottle is the brand's own bottle,
// built in 3D from the brand's cut-out bottle picture, so its real shape and label show. Nothing is
// drawn and nobody's own photo is used: a bottle with no brand picture yet gets a name plate, and its
// 3D bottle is made on request from a real photo (Glen, December 20; data/remote-bottles.ts). The plate
// says so until the bottle arrives, then the bottle takes its place. The priciest kinds
// go on the top shelves, with no prices anywhere. The drawing runs in a WebView (WebGL on Metal);
// each bottle has a native button over it, so taps and VoiceOver work as before. If 3D cannot
// draw, onFail shows the list.
import { type ComponentType, type MutableRefObject, type Ref, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, PixelRatio, StyleSheet, View } from 'react-native';
import { WebView as RNWebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';
import { Icon } from '@/design/components/Icon';
import { Press } from '@/design/components/Press';
import { Text } from '@/design/components/Text';
import { colors } from '@/design/tokens';
import { fonts } from '@/design/typography';
import { brandBottleFor } from '@/data/brand-bottles';
import { artKey, artOnItsWay, remoteArtFor, type RemoteArt } from '@/data/remote-bottles';
import { canMake3D, offersMake3D } from '@/lib/make-3d';
import { bottleA11yLabel, leftOf } from '@/lib/levels';
import { brandPictureData } from './photos';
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

type Spot = { key: string; x: number; top: number; base: number; kind: 'bottle' | 'plate' };
type Brand = { id: string; h: number; n: number; d: number };

/**
 * Each slot's brand bottle (picture and real size): the brand picture in the app, else the 3D bottle
 * made on request (its picture is already a data URL).
 */
function brandsFor(shelves: Slot[][], remote: Record<string, RemoteArt>) {
  const out = new Map<string, Brand & { image: number | string }>();
  for (const s of shelves.flat()) {
    const b = brandBottleFor(s.front.name);
    if (b) {
      out.set(s.key, { id: b.slug, image: b.image, h: b.h, n: b.n, d: b.d });
      continue;
    }
    const k = artKey(s.front.name);
    const r = k ? remote[k] : undefined;
    if (k && r?.status === 'done' && r.data) out.set(s.key, { id: `art:${k}`, image: r.data, h: r.h ?? 0.3, n: r.n ?? 2, d: r.d ?? 1 });
  }
  return out;
}

/** Made-on-request 3D bottles for the bottles on these shelves, checked again every 10 minutes and when the app comes back. */
function useRemoteArt(shelves: Slot[][]) {
  const [remote, setRemote] = useState<Record<string, RemoteArt>>({});
  const asks = useMemo(() => shelves.flat().map((s) => ({ name: s.front.name, category: s.front.category })), [shelves]);
  useEffect(() => {
    let live = true;
    const load = () =>
      remoteArtFor(asks).then((r) => {
        if (live) setRemote(r);
      });
    void load();
    const timer = setInterval(load, 10 * 60 * 1000);
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') void load();
    });
    return () => {
      live = false;
      clearInterval(timer);
      sub.remove();
    };
  }, [asks]);
  return remote;
}

function ShelfView({ shelves, per, width, onOpen, onFail, snapshotRef }: { shelves: Slot[][]; per: number; width: number; onOpen: (id: string) => void; onFail?: () => void; snapshotRef?: MutableRefObject<BarSnapshot | null> }) {
  const height = Math.round(width / barAspect(per, shelves.length));
  const web = useRef<WebHandle>(null);
  const [ready, setReady] = useState(false);
  const [spots, setSpots] = useState<Spot[] | null>(null);
  // Brand bottle per slot, once its picture is handed over (null: none, a name plate). Null until the first pass is done.
  const [photos, setPhotos] = useState<Record<string, Brand | null> | null>(null);
  const remote = useRemoteArt(shelves);
  const brands = useMemo(() => brandsFor(shelves, remote), [shelves, remote]);
  const given = useRef(new Set<string>());
  const snapWait = useRef<((d: string | null) => void) | null>(null);
  const drawnRef = useRef(false);

  // Hand over each brand picture (bundled in the app, so this is quick). Draw once they are in,
  // or after 5 s with what has arrived, then again as late ones come in.
  useEffect(() => {
    let live = true;
    const out: Record<string, Brand | null> = {};
    for (const s of shelves.flat()) out[s.key] = null;
    const jobs = [...brands].map(async ([key, { image, ...b }]) => {
      const data = typeof image === 'string' ? image : await brandPictureData(b.id, image);
      if (!live || !data) return;
      if (!given.current.has(b.id) && web.current && ready) {
        web.current.injectJavaScript(`window.addPhoto(${JSON.stringify(b.id)}, ${JSON.stringify(data)}); true;`);
        given.current.add(b.id);
      }
      if (given.current.has(b.id)) out[key] = b;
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
  }, [brands, shelves, ready]);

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
        if (!slot) return null;
        const k = p.kind === 'plate' ? artKey(slot.front.name) : null;
        return <BottleSpot key={p.key} spot={p} slot={slot} w={(width / per) * 0.86} onOpen={onOpen} coming={!!k && artOnItsWay(remote[k])} offer={!!k && canMake3D() && offersMake3D(slot.front.name, remote[k])} />;
      })}
    </View>
  );
}

// The tap area: the bottle itself, or for a name plate the plate plus the empty space above it,
// so the small plate is easy to hit (at least 44 points tall either way).
function hitBox(spot: Spot, w: number) {
  const top = spot.kind === 'plate' ? Math.min(spot.top, spot.base - 90) : spot.top;
  const bottom = spot.kind === 'plate' ? spot.base + 8 : spot.base;
  return { position: 'absolute' as const, left: spot.x - w / 2, top, width: w, height: Math.max(44, bottom - top) };
}

function BottleSpot({ spot, slot, w, onOpen, coming, offer }: { spot: Spot; slot: Slot; w: number; onOpen: (id: string) => void; coming?: boolean; offer?: boolean }) {
  const b = slot.front;
  const chip = [slot.count > 1 && !slot.pack ? `×${slot.count}` : '', slot.pack ? `${leftOf(b.level, b.packSize ?? 0)} left` : '', showsPercent(slot) ? `${Math.round(slot.level * 100)}%` : '']
    .filter(Boolean)
    .join(' · ');
  const label = `${bottleA11yLabel(b.name, b.category, b.level, b.packSize)}${slot.count > 1 ? `. You have ${slot.count}` : ''}${coming ? '. 3D bottle on its way' : offer ? '. No 3D bottle yet. Open it to make one from a photo' : ''}`;
  return (
    <>
      <Press
        onPress={() => onOpen(b.id)}
        accessibilityLabel={label}
        accessibilityHint="Opens the bottle"
        style={hitBox(spot, w)}
      >
        <View style={{ flex: 1 }} />
      </Press>
      {coming ? (
        <View pointerEvents="none" style={[styles.coming, { top: Math.max(0, spot.base - 68), left: spot.x - 50 }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <ActivityIndicator size="small" color={colors.brass} />
          <Text style={styles.comingText} numberOfLines={2}>
            3D bottle on its way
          </Text>
        </View>
      ) : null}
      {offer ? (
        <View pointerEvents="none" style={[styles.coming, { top: Math.max(0, spot.base - 64), left: spot.x - 50 }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Icon name="camera" size={20} color={colors.brass} />
          <Text style={[styles.comingText, styles.offerText]} numberOfLines={2}>
            Tap to make it 3D
          </Text>
        </View>
      ) : null}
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
  coming: { position: 'absolute', width: 100, alignItems: 'center', gap: 4 },
  offerText: { color: colors.cream },
  comingText: { fontFamily: fonts.medium, fontSize: 11, lineHeight: 13, color: colors.dust, textAlign: 'center' },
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
