import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors } from '../tokens';

/** True when the user turned on Reduce Transparency. Glass then turns into a solid surface. */
export function useReduceTransparency(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceTransparencyEnabled()
      .then((v) => live && setOn(v))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setOn);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return on;
}

const LIQUID = Platform.OS === 'ios' && isLiquidGlassAvailable();

/**
 * A glass surface for controls only (buttons, bars, sheets on the invite), never for content.
 * iOS 26 gets Liquid Glass. Older iOS gets a blur. Reduce Transparency gets a solid surface.
 */
export function Glass({ children, style, interactive, radius = 22 }: { children: ReactNode; style?: StyleProp<ViewStyle>; interactive?: boolean; radius?: number }) {
  const solid = useReduceTransparency();
  const shape = { borderRadius: radius, overflow: 'hidden' as const };
  if (solid) return <View style={[shape, styles.solid, style]}>{children}</View>;
  if (LIQUID) {
    return (
      <GlassView glassEffectStyle="regular" colorScheme="dark" isInteractive={interactive} style={[shape, style]}>
        {children}
      </GlassView>
    );
  }
  return (
    <BlurView intensity={40} tint="dark" style={[shape, styles.blur, style]}>
      {children}
    </BlurView>
  );
}

const styles = StyleSheet.create({
  solid: { backgroundColor: colors.raised, borderWidth: 1, borderColor: colors.line },
  blur: { backgroundColor: 'rgba(20,13,15,0.55)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(226,205,164,0.18)' },
});
