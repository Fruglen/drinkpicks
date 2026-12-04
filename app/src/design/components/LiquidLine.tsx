import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { clampLevel, LOW } from '@/lib/levels';
import { colors } from '../tokens';

type Props = { level: number; vertical?: boolean; length?: number; thickness?: number };

/** The bottle's real fill level. Brass, or wineRose below 25%. Gentle spring on change. */
export function LiquidLine({ level, vertical = false, length, thickness = 4 }: Props) {
  const reduce = useReducedMotion();
  const l = clampLevel(level);
  const v = useSharedValue(l);
  useEffect(() => {
    v.set(reduce ? l : withSpring(l, { damping: 16, stiffness: 120, mass: 0.8 }));
  }, [l, reduce, v]);
  const fill = useAnimatedStyle(() =>
    vertical ? { height: `${v.get() * 100}%` } : { width: `${v.get() * 100}%` },
  );
  const color = l < LOW ? colors.wineRose : colors.brass;
  return (
    <View
      accessible={false}
      style={[
        styles.track,
        vertical
          ? { width: thickness, height: length ?? '100%', justifyContent: 'flex-end' }
          : { height: thickness, width: length ?? '100%' },
        { borderRadius: thickness / 2 },
      ]}>
      <Animated.View style={[{ backgroundColor: color, borderRadius: thickness / 2 }, vertical ? { width: '100%' } : { height: '100%' }, fill]} />
    </View>
  );
}

const styles = StyleSheet.create({ track: { backgroundColor: colors.line, overflow: 'hidden' } });
