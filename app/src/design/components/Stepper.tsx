import { StyleSheet, View } from 'react-native';
import { selectHaptic } from '@/lib/feel';
import { colors } from '../tokens';
import { fonts } from '../typography';
import { Icon } from './Icon';
import { Press } from './Press';
import { Text } from './Text';

export function Stepper({ value, onChange, min = 1, max = 99, label, suffix }: { value: number; onChange: (v: number) => void; min?: number; max?: number; label: string; suffix?: string }) {
  const set = (v: number) => {
    const n = Math.max(min, Math.min(max, v));
    if (n !== value) {
      selectHaptic();
      onChange(n);
    }
  };
  return (
    <View style={styles.row} accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ now: value, min, max, text: `${value}${suffix ? ' ' + suffix : ''}` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => set(value + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}>
      <Press onPress={() => set(value - 1)} style={[styles.btn, value <= min && styles.off]} accessibilityLabel={`Less ${label}`}>
        <Icon name="minus" size={18} color={colors.brass} strokeWidth={2.4} />
      </Press>
      <Text style={styles.value}>{value}</Text>
      <Press onPress={() => set(value + 1)} style={[styles.btn, value >= max && styles.off]} accessibilityLabel={`More ${label}`}>
        <Icon name="plus" size={18} color={colors.brass} strokeWidth={2.4} />
      </Press>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  btn: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.4 },
  value: { fontFamily: fonts.bold, fontSize: 18, color: colors.cream, minWidth: 30, textAlign: 'center' },
});
