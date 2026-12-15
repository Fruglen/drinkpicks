import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { selectHaptic } from '@/lib/feel';
import { colors } from '../tokens';
import { Press } from './Press';
import { Text } from './Text';

/** Row toggle from the prototype: emerald track when on, #463538 when off; the knob springs (playbook B9). */
export function ToggleRow({ label, value, onChange, hint, last }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string; last?: boolean }) {
  const reduce = useReducedMotion();
  const x = useSharedValue(value ? 20 : 0);
  useEffect(() => {
    x.set(reduce ? (value ? 20 : 0) : withSpring(value ? 20 : 0, { damping: 14, stiffness: 260 }));
  }, [value, reduce, x]);
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  return (
    <Press
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={() => {
        selectHaptic();
        onChange(!value);
      }}
      scaleTo={0.99}
      style={[styles.row, !last && styles.border]}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodySm" style={{ color: colors.mist }}>{label}</Text>
        {hint ? <Text variant="caption">{hint}</Text> : null}
      </View>
      <View style={[styles.track, { backgroundColor: value ? colors.emerald : '#463538' }]}>
        <Animated.View style={[styles.knob, knob]} />
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: 16, paddingVertical: 8, gap: 12 },
  border: { borderBottomWidth: 1, borderBottomColor: colors.raised },
  track: { width: 48, height: 28, borderRadius: 14, padding: 3 },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.cream },
});
