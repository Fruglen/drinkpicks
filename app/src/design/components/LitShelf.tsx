import { Image, ImageSource } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import RNMaskedView from '@react-native-masked-view/masked-view';
import { ReactNode, useState } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { colors } from '../tokens';
import { Icon } from './Icon';
import { LiquidVeil } from './LiquidVeil';

/** Back wall #0F090A with a soft oxblood radial light from below. */
export function BackWall({ children, style, radius = 0 }: { children?: ReactNode; style?: StyleProp<ViewStyle>; radius?: number }) {
  return (
    <View style={[{ backgroundColor: colors.backWall, overflow: 'hidden', borderRadius: radius }, style]}>
      <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 100 100" accessible={false}>
        <Defs>
          <RadialGradient id="wall" cx="50" cy="100" rx="60" ry="80" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor="rgb(150,44,58)" stopOpacity={0.26} />
            <Stop offset="0.6" stopColor="rgb(150,44,58)" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill="url(#wall)" />
      </Svg>
      {children}
    </View>
  );
}

/** Walnut shelf strip: 10pt, #55202A to #2A1216, soft shadow, cream 12% top highlight. */
export function ShelfStrip({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.shelfShadow, style]} accessible={false}>
      <LinearGradient colors={[colors.shelfTop, colors.shelfBottom]} style={styles.shelf}>
        <View style={styles.highlight} />
      </LinearGradient>
    </View>
  );
}

/** Bottle photo with the horizontal edge fade (transparent, opaque 14%-86%, transparent). Empty = 38% and desaturated.
 * While a web photo loads, or if it can't load (offline, first time), the drawn brass bottle shows instead.
 * `level` draws the liquid level on the photo (LiquidVeil), fitted to the photo's own width. */
export function BottlePhoto({ source, height, empty, style, level, levelActive }: { source: ImageSource | number | string | null; height: number; empty?: boolean; style?: StyleProp<ViewStyle>; level?: number; levelActive?: boolean }) {
  const [aspect, setAspect] = useState<number | null>(null);
  const [shown, setShown] = useState(false);
  const [boxW, setBoxW] = useState(0);
  // The photo is drawn "contain", centred: its shown width is the height times its shape, at most the box.
  const photoW = aspect && boxW ? Math.min(boxW, height * aspect) : 0;
  return (
    <MaskedView
      style={[{ height, width: '100%' }, style]}
      maskElement={
        <LinearGradient
          colors={['transparent', '#000', '#000', 'transparent']}
          locations={[0, 0.14, 0.86, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFill}
        />
      }>
      <View style={StyleSheet.absoluteFill} onLayout={level == null ? undefined : (e) => setBoxW(e.nativeEvent.layout.width)}>
        {!shown ? (
          <View style={[StyleSheet.absoluteFill, styles.drawn, empty && styles.drawnEmpty]} accessible={false}>
            <Icon name="bottle" size={Math.round(height * 0.72)} color={colors.brass} strokeWidth={1.2} />
          </View>
        ) : null}
        {source ? (
          <Image
            source={source}
            contentFit="contain"
            contentPosition="bottom"
            style={[StyleSheet.absoluteFill, empty && styles.empty]}
            transition={150}
            accessible={false}
            onLoad={(e) => {
              setShown(true);
              if (level != null && e.source.height > 0) setAspect(e.source.width / e.source.height);
            }}
            onError={() => setShown(false)}
          />
        ) : null}
        {level != null && photoW > 0 ? (
          <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, width: photoW, left: (boxW - photoW) / 2, overflow: 'hidden' }}>
            <LiquidVeil level={level} height={height} active={levelActive} />
          </View>
        ) : null}
      </View>
    </MaskedView>
  );
}

// The package's class typings predate React 19 types; the runtime component is fine.
const MaskedView = RNMaskedView as unknown as React.ComponentType<{ style?: StyleProp<ViewStyle>; maskElement: React.ReactElement; children?: ReactNode }>;

const styles = StyleSheet.create({
  drawn: { alignItems: 'center', justifyContent: 'flex-end', opacity: 0.85 },
  drawnEmpty: { opacity: 0.38 },
  // A solid background lets iOS draw the shadow fast. The gradient covers it.
  shelfShadow: { height: 10, backgroundColor: colors.shelfBottom, shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 8, shadowOffset: { width: 0, height: 6 } },
  shelf: { flex: 1 },
  highlight: { height: 1, backgroundColor: colors.shelfHighlight },
  empty: { opacity: 0.38, filter: [{ grayscale: 0.7 }] },
});
