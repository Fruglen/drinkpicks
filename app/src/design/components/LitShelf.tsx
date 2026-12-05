import { Image, ImageSource } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import RNMaskedView from '@react-native-masked-view/masked-view';
import { ReactNode } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { colors } from '../tokens';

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

/** Bottle photo with the horizontal edge fade (transparent, opaque 14%-86%, transparent). Empty = 38% and desaturated. */
/** `fallback` shows while a web photo loads and stays if it can't load (offline). `children` lie over the photo, inside the edge fade. */
export function BottlePhoto({ source, height, empty, style, fallback, children }: { source: ImageSource | number | string | null; height: number; empty?: boolean; style?: StyleProp<ViewStyle>; fallback?: number | null; children?: ReactNode }) {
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
      {source ? (
        <Image
          source={source}
          contentFit="contain"
          contentPosition="bottom"
          placeholder={fallback ?? undefined}
          placeholderContentFit="contain"
          style={[StyleSheet.absoluteFill, empty && styles.empty]}
          transition={150}
          accessible={false}
        />
      ) : null}
      {children}
    </MaskedView>
  );
}

// The package's class typings predate React 19 types; the runtime component is fine.
const MaskedView = RNMaskedView as unknown as React.ComponentType<{ style?: StyleProp<ViewStyle>; maskElement: React.ReactElement; children?: ReactNode }>;

const styles = StyleSheet.create({
  // A solid background lets iOS draw the shadow fast. The gradient covers it.
  shelfShadow: { height: 10, backgroundColor: colors.shelfBottom, shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 8, shadowOffset: { width: 0, height: 6 } },
  shelf: { flex: 1 },
  highlight: { height: 1, backgroundColor: colors.shelfHighlight },
  empty: { opacity: 0.38, filter: [{ grayscale: 0.7 }] },
});
