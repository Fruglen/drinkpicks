// My Bar as a real 3D back bar (Glen, December 6): every bottle drawn in 3D with its own shape,
// glass and label, the liquid at its real level, the priciest bottles on the top shelves and no
// prices anywhere. The drawing runs in a WebView (WebGL on Metal); each bottle has a native
// button over it, so taps and VoiceOver work as before. If 3D cannot draw, onFail shows the list.
import { type ComponentType, type Ref, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, PixelRatio, StyleSheet, View } from 'react-native';
import { WebView as RNWebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';
import { Press } from '@/design/components/Press';
import { Text } from '@/design/components/Text';
import { colors } from '@/design/tokens';
import { fonts } from '@/design/typography';
import { bottleA11yLabel, leftOf } from '@/lib/levels';
import { barAspect, perShelf, shelvesFor, showsPercent, slotsFor, type ShelfBottle, type Slot } from './plan';
import { BAR3D_HTML } from './web-bundle';

// The package types WebView as a plain function component; at run time it takes a ref with these.
type WebHandle = { injectJavaScript(js: string): void; reload(): void };
const WebView = RNWebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebHandle> }>;

/** Most shelves drawn by one view; taller bars stack views (keeps each drawing small enough). */
const SHELVES_PER_VIEW = 5;

type Props = { bottles: readonly ShelfBottle[]; width: number; onOpen: (id: string) => void; onFail?: () => void };

export function BarShelf3D({ bottles, width, onOpen, onFail }: Props) {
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
        <ShelfView key={i} shelves={v} per={per} width={width} onOpen={onOpen} onFail={onFail} />
      ))}
    </View>
  );
}

type Spot = { key: string; x: number; top: number; base: number };

function ShelfView({ shelves, per, width, onOpen, onFail }: { shelves: Slot[][]; per: number; width: number; onOpen: (id: string) => void; onFail?: () => void }) {
  const height = Math.round(width / barAspect(per, shelves.length));
  const web = useRef<WebHandle>(null);
  const [ready, setReady] = useState(false);
  const [spots, setSpots] = useState<Spot[] | null>(null);
  const payload = useMemo(() => JSON.stringify({ shelves, per, width, height, dpr: Math.min(3, PixelRatio.get()) }), [shelves, per, width, height]);
  const sent = useRef('');
  const draw = useCallback(() => {
    if (!web.current || sent.current === payload) return;
    sent.current = payload;
    web.current.injectJavaScript(`window.drawBar(${payload}); true;`);
  }, [payload]);
  // Redraw when the bottles change, once the page is loaded.
  useEffect(() => {
    if (ready) draw();
  }, [ready, draw]);
  const bySlot = useMemo(() => new Map(shelves.flat().map((s) => [s.key, s])), [shelves]);

  const onMessage = (e: WebViewMessageEvent) => {
    try {
      const m = JSON.parse(e.nativeEvent.data) as { type: 'drawn'; spots: Spot[] } | { type: 'failed'; message: string };
      if (m.type === 'drawn') setSpots(m.spots);
      else onFail?.();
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
  const label = `${bottleA11yLabel(b.name, b.category, b.level, b.packSize)}${slot.count > 1 ? `. You have ${slot.count}` : ''}`;
  return (
    <>
      <Press
        onPress={() => onOpen(b.id)}
        accessibilityLabel={label}
        accessibilityHint="Opens the bottle"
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
