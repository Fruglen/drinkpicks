import { StyleSheet, View } from 'react-native';
import { BottleThumb } from '@/design/components/Bottle';
import { Icon } from '@/design/components/Icon';
import { Press } from '@/design/components/Press';
import { Text } from '@/design/components/Text';
import { colors } from '@/design/tokens';
import { fonts } from '@/design/typography';

type Props = { name: string; kind: string; image?: string | null; onPress: () => void; selected?: boolean; manual?: boolean; /** Tapping adds it at once: shows a plus. */ adds?: boolean };

/** One bottle in a search list. */
export function ResultRow({ name, kind, image, onPress, selected, manual, adds }: Props) {
  return (
    <Press
      onPress={onPress}
      accessibilityLabel={`${adds ? 'Add ' : ''}${name}, ${kind}${selected ? ', selected. Tap to change' : ''}`}
      accessibilityState={{ selected: !!selected }}
      style={[styles.result, selected && { borderColor: colors.brass }]}>
      {manual ? (
        <View style={styles.manualIcon}><Icon name="edit" size={20} color={colors.brass} /></View>
      ) : (
        <BottleThumb imageUri={image} name={name} w={adds ? 32 : 44} h={adds ? 44 : 60} />
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="h3" style={{ fontSize: 15 }}>{name}</Text>
        <Text variant="caption" style={{ color: colors.mist }}>{kind}</Text>
      </View>
      {selected ? <Text style={styles.selected}>Selected</Text> : null}
      {adds ? <Icon name="plus" size={18} color={colors.brass} /> : null}
    </Press>
  );
}

const styles = StyleSheet.create({
  result: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8, paddingLeft: 8, paddingRight: 14, borderRadius: 14, borderWidth: 1.5, borderColor: colors.raised, backgroundColor: colors.surface },
  manualIcon: { width: 44, height: 60, borderRadius: 10, backgroundColor: colors.backWall, alignItems: 'center', justifyContent: 'center' },
  selected: { fontFamily: fonts.bold, fontSize: 13, color: colors.brass },
});
