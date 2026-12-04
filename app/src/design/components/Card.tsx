import { ReactNode } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { colors, radius } from '../tokens';
import { Press } from './Press';

type Props = { children: ReactNode; style?: StyleProp<ViewStyle>; tinted?: boolean; onPress?: () => void; accessibilityLabel?: string };

/** Card: surface, 1px raised border, radius 16. "tinted" = oxblood banner card. */
export function Card({ children, style, tinted, onPress, accessibilityLabel }: Props) {
  const s = [styles.card, tinted && styles.tinted, style];
  if (onPress) {
    return (
      <Press onPress={onPress} style={s} accessibilityLabel={accessibilityLabel}>
        {children}
      </Press>
    );
  }
  return <View style={s}>{children}</View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.raised, borderRadius: radius.card, padding: 14 },
  tinted: { backgroundColor: colors.iconTile, borderColor: colors.oxbloodDark, borderRadius: 18, padding: 16 },
});
