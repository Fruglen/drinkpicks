import { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '../tokens';
import { fonts } from '../typography';
import { Icon } from './Icon';
import { Press } from './Press';
import { Text } from './Text';

/** Grouped list card (Bought at / Added / toggles). */
export function Group({ children }: { children: ReactNode }) {
  return <View style={styles.group}>{children}</View>;
}

export function InfoRow({ label, value, onPress, last, valueColor }: { label: string; value?: string; onPress?: () => void; last?: boolean; valueColor?: string }) {
  const body = (
    <>
      <Text variant="bodySm" style={{ color: colors.mist, flexShrink: 1 }}>{label}</Text>
      <View style={styles.right}>
        {value ? <Text style={[styles.value, valueColor ? { color: valueColor } : null]}>{value}</Text> : null}
        {onPress ? <Icon name="chevronRight" size={18} color={colors.dust} /> : null}
      </View>
    </>
  );
  if (onPress) {
    return (
      <Press onPress={onPress} scaleTo={0.99} accessibilityLabel={value ? `${label}, ${value}` : label} style={[styles.row, !last && styles.border]}>
        {body}
      </Press>
    );
  }
  return <View style={[styles.row, !last && styles.border]} accessible accessibilityLabel={`${label}, ${value ?? ''}`}>{body}</View>;
}

export function SectionTitle({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="h2" accessibilityRole="header">{title}</Text>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.raised, borderRadius: 16 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52, paddingHorizontal: 16, paddingVertical: 12, gap: 12 },
  border: { borderBottomWidth: 1, borderBottomColor: colors.raised },
  right: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  value: { fontFamily: fonts.bold, fontSize: 15, color: colors.cream, textAlign: 'right' },
  section: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 32 },
});
