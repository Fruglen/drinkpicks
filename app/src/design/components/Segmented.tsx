import { StyleSheet, View } from 'react-native';
import { BUCKET_LABEL, BUCKETS, type Bucket } from '@/lib/levels';
import { selectHaptic } from '@/lib/feel';
import { colors } from '../tokens';
import { fonts } from '../typography';
import { Press } from './Press';
import { Text } from './Text';

/** Full / Half / Low / Empty. Selected Low or Empty uses wineRose, others brass. */
export function LevelSegmented({ value, onChange, compact, label }: { value: Bucket | null; onChange: (b: Bucket) => void; compact?: boolean; label?: string }) {
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={label ?? 'How full is it?'}>
      {BUCKETS.map((b) => {
        const on = value === b;
        const warm = b === 'low' || b === 'empty';
        return (
          <Press
            key={b}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={BUCKET_LABEL[b]}
            onPress={() => {
              selectHaptic();
              onChange(b);
            }}
            style={[styles.opt, compact && styles.compact, on && { backgroundColor: warm ? colors.wineRose : colors.brass, borderColor: warm ? colors.wineRose : colors.brass }]}>
            <Text style={[styles.label, { color: on ? colors.selectedChipText : colors.chipText }, compact && { fontSize: 14 }]}>{BUCKET_LABEL[b]}</Text>
          </Press>
        );
      })}
    </View>
  );
}

/** Generic pill segmented control (Friends visibility, party tabs). */
export function Segmented<T extends string>({ options, value, onChange, labels }: { options: readonly T[]; value: T; onChange: (v: T) => void; labels?: Partial<Record<T, string>> }) {
  return (
    <View style={styles.pillRow} accessibilityRole="radiogroup">
      {options.map((o) => {
        const on = o === value;
        return (
          <Press
            key={o}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={() => {
              selectHaptic();
              onChange(o);
            }}
            style={[styles.pill, on && { backgroundColor: colors.brass }]}>
            <Text style={[styles.pillLabel, { color: on ? colors.selectedChipText : colors.heroSub }]}>{labels?.[o] ?? o}</Text>
          </Press>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  opt: { flex: 1, height: 48, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  compact: { height: 44, borderRadius: 12 },
  label: { fontFamily: fonts.bold, fontSize: 15 },
  pillRow: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: 24, borderWidth: 1, borderColor: colors.raised, padding: 4, gap: 4 },
  pill: { flex: 1, minHeight: 44, borderRadius: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  pillLabel: { fontFamily: fonts.bold, fontSize: 14 },
});
