import { ActivityIndicator, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { colors, radius } from '../tokens';
import { fonts } from '../typography';
import { Icon, IconName } from './Icon';
import { Press } from './Press';
import { Text } from './Text';

type Kind = 'primary' | 'secondary' | 'ghost' | 'danger';
type Props = {
  label: string;
  onPress?: () => void;
  kind?: Kind;
  icon?: IconName;
  small?: boolean;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
};

export function Button({ label, onPress, kind = 'primary', icon, small, disabled, loading, style, accessibilityLabel, accessibilityHint }: Props) {
  const fg = kind === 'primary' ? colors.onEmerald : kind === 'danger' ? colors.wineRose : kind === 'ghost' ? colors.heroSub : colors.brass;
  return (
    <Press
      onPress={disabled || loading ? undefined : onPress}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      style={[
        styles.base,
        small ? styles.small : styles.big,
        kind === 'primary' && styles.primary,
        kind === 'secondary' && styles.secondary,
        kind === 'danger' && styles.danger,
        disabled && styles.disabled,
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          {icon ? <Icon name={icon} size={small ? 16 : 18} color={fg} strokeWidth={2.4} /> : null}
          <Text style={[styles.label, { color: fg, fontSize: small ? 14 : 16, fontFamily: kind === 'primary' ? fonts.bold : fonts.semibold }]}>
            {label}
          </Text>
        </View>
      )}
    </Press>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, borderRadius: radius.pill },
  big: { minHeight: 52 },
  small: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22 },
  primary: { backgroundColor: colors.emerald },
  secondary: { borderWidth: 1.5, borderColor: colors.brass },
  danger: { borderWidth: 1.5, borderColor: colors.wineRose },
  disabled: { opacity: 0.45 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { textAlign: 'center' },
});
