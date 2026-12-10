import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { monthShort } from '@/lib/format';
import { colors } from '../tokens';
import { fonts } from '../typography';
import { BottleThumb } from './Bottle';
import { Icon } from './Icon';
import { Press } from './Press';
import { Text } from './Text';

/** "DEC / 12" block (PartyPlan.dc.html). */
export function DateBlock({ iso, size = 56 }: { iso: string; size?: number }) {
  return (
    <View style={[styles.date, { width: size, height: size + 4 }]} accessible={false}>
      <Text style={styles.month}>{monthShort(iso)}</Text>
      <Text style={styles.day}>{new Date(iso).getDate()}</Text>
    </View>
  );
}

/** One line of a party drink list: thumb, name, note, and an optional right-side action. */
export function DrinkLine({
  name,
  photoName,
  note,
  noteColor,
  imageKey,
  category,
  right,
  onPress,
  accessibilityLabel,
}: {
  name: string;
  /** Bottle name used to find its photo, when `name` also shows a count like "× 2". */
  photoName?: string;
  note?: string;
  noteColor?: string;
  imageKey?: string | null;
  category?: string | null;
  right?: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const body = (
    <>
      {imageKey || category ? (
        <BottleThumb imageUri={imageKey} name={photoName ?? name} level={1} w={36} h={48} />
      ) : (
        <View style={styles.supply}>
          <Icon name="glass" size={18} color={colors.brass} />
        </View>
      )}
      <View style={styles.text}>
        <Text variant="h3" numberOfLines={2}>
          {name}
        </Text>
        {note ? (
          <Text variant="caption" style={noteColor ? { color: noteColor } : undefined}>
            {note}
          </Text>
        ) : null}
      </View>
    </>
  );
  return (
    <View style={styles.row}>
      {onPress ? (
        <Press onPress={onPress} accessibilityLabel={accessibilityLabel ?? name} style={styles.main}>
          {body}
        </Press>
      ) : (
        <View style={styles.main} accessible accessibilityLabel={accessibilityLabel ?? [name, note].filter(Boolean).join('. ')}>
          {body}
        </View>
      )}
      {right}
    </View>
  );
}

/** Small brass "Covered" tick. */
export function CoveredTag() {
  return (
    <View style={styles.tag} accessibilityLabel="Covered">
      <Icon name="check" size={14} color={colors.sage} />
      <Text variant="caption" style={{ color: colors.sage }}>
        Covered
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  date: { borderRadius: 14, backgroundColor: colors.oxbloodDark, borderWidth: 1, borderColor: colors.oxblood, alignItems: 'center', justifyContent: 'center' },
  month: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 1.2, color: colors.brass },
  day: { fontFamily: fonts.serif, fontSize: 26, lineHeight: 28, color: colors.cream },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  text: { flex: 1, gap: 2 },
  supply: { width: 36, height: 48, borderRadius: 10, backgroundColor: colors.iconTile, alignItems: 'center', justifyContent: 'center' },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
