import { ScrollView, StyleSheet } from 'react-native';
import { colors } from '../tokens';
import { fonts } from '../typography';
import { Press } from './Press';
import { Text } from './Text';

type Props = { label: string; selected?: boolean; onPress?: () => void; accessibilityLabel?: string };

export function Chip({ label, selected, onPress, accessibilityLabel }: Props) {
  return (
    <Press
      onPress={onPress}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: !!selected }}
      style={[styles.chip, selected && styles.selected]}>
      <Text style={[styles.label, { color: selected ? colors.selectedChipText : colors.chipText }]}>{label}</Text>
    </Press>
  );
}

export function ChipRow<T extends string>({ options, value, onChange, scroll = true, labels }: { options: readonly T[]; value: T; onChange: (v: T) => void; scroll?: boolean; labels?: Partial<Record<T, string>> }) {
  const chips = options.map((o) => <Chip key={o} label={labels?.[o] ?? o} selected={o === value} onPress={() => onChange(o)} />);
  if (!scroll) return <>{chips}</>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} style={styles.scroll}>
      {chips}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  chip: { minHeight: 44, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, justifyContent: 'center' },
  selected: { backgroundColor: colors.brass, borderColor: colors.brass },
  label: { fontFamily: fonts.semibold, fontSize: 14 },
  row: { gap: 8, paddingHorizontal: 20 },
  scroll: { marginHorizontal: -20, flexGrow: 0 },
});
