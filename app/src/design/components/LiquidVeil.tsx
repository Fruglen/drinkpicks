import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { colors } from '../tokens';

// Where the liquid surface sits on a bottle photo, as a share of the photo's height from the top.
// Most bottles hold their liquid in the body: full is at the shoulder, empty just above the base.
const FULL_Y = 0.38;
const EMPTY_Y = 0.95;

export const surfaceY = (level: number, height: number) => height * (EMPTY_Y - Math.min(1, Math.max(0, level)) * (EMPTY_Y - FULL_Y));

/**
 * Shows how full a bottle is on its photo: the glass above the liquid goes dark, and a soft glowing
 * line marks the surface. When the level changes the surface eases to it with a small slosh.
 * Lies over the photo inside its edge fade. With Reduce Motion on, it moves without the slosh.
 */
export function LiquidVeil({ level, height, active = false }: { level: number; height: number; active?: boolean }) {
  const reduce = useReducedMotion();
  const y = useSharedValue(surfaceY(level, height));
  const tilt = useSharedValue(0);
  const glow = useSharedValue(0.7);

  useEffect(() => {
    const target = surfaceY(level, height);
    if (reduce) {
      y.value = withTiming(target, { duration: 120 });
      return;
    }
    const drop = target - y.value;
    y.value = withSpring(target, { damping: 16, stiffness: 150, mass: 0.9 });
    // The surface leans a little the way it moved, then settles: about 3 degrees at most.
    if (Math.abs(drop) > 2) {
      const lean = Math.max(-3, Math.min(3, drop * 0.08));
      tilt.value = withSequence(withTiming(lean, { duration: 140 }), withSpring(0, { damping: 5, stiffness: 90 }));
    }
  }, [level, height, reduce, y, tilt]);

  useEffect(() => {
    glow.value = withTiming(active ? 1 : 0.7, { duration: reduce ? 0 : 220 });
  }, [active, reduce, glow]);

  // Only the body darkens: the neck and cap above the shoulder look the same at any level.
  const veil = useAnimatedStyle(() => ({ top: height * FULL_Y, height: Math.max(0, y.value - height * FULL_Y) }));
  const surface = useAnimatedStyle(() => ({
    top: y.value - 10,
    opacity: glow.value * (y.value < height * (FULL_Y + 0.02) || y.value > height * (EMPTY_Y - 0.02) ? 0 : 1),
    transform: [{ rotate: `${tilt.value}deg` }],
  }));

  return (
    <>
      <Animated.View pointerEvents="none" style={[styles.veil, veil]}>
        <LinearGradient colors={['rgba(15,9,10,0)', 'rgba(15,9,10,0.55)', 'rgba(15,9,10,0.72)']} locations={[0, 0.3, 1]} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[styles.surface, surface]}>
        {/* A warm light just under the surface, like light through the liquid. */}
        <LinearGradient colors={['rgba(197,162,107,0)', 'rgba(197,162,107,0.22)', 'rgba(197,162,107,0)']} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
        <LinearGradient
          colors={['rgba(226,205,164,0)', colors.champagne, 'rgba(226,205,164,0)']}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={styles.line}
        />
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  veil: { position: 'absolute', left: 0, right: 0 },
  surface: { position: 'absolute', left: '8%', right: '8%', height: 20, justifyContent: 'center', shadowColor: colors.brass, shadowOpacity: 0.9, shadowRadius: 8, shadowOffset: { width: 0, height: 0 } },
  line: { height: 2, borderRadius: 1 },
});
