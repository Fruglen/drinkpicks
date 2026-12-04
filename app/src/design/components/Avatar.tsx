import { StyleSheet, View } from 'react-native';
import { colors } from '../tokens';
import { fonts } from '../typography';
import { Text } from './Text';

export function Avatar({ initials, color, size = 40, ring }: { initials: string; color?: string | null; size?: number; ring?: boolean }) {
  return (
    <View
      accessible={false}
      style={[styles.a, { width: size, height: size, borderRadius: size / 2, backgroundColor: color ?? colors.oxblood }, ring && styles.ring]}>
      <Text style={[styles.t, { fontSize: size * 0.34 }]} maxFontSizeMultiplier={1}>{initials}</Text>
    </View>
  );
}

export function AvatarStack({ people, extra, size = 36 }: { people: { initials: string; color?: string | null }[]; extra?: number; size?: number }) {
  return (
    <View style={{ flexDirection: 'row' }}>
      {people.map((p, n) => (
        <View key={n} style={{ marginLeft: n ? -10 : 0 }}>
          <Avatar initials={p.initials} color={p.color} size={size} ring />
        </View>
      ))}
      {extra ? (
        <View style={{ marginLeft: -10 }}>
          <Avatar initials={`+${extra}`} color={colors.raised} size={size} ring />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  a: { alignItems: 'center', justifyContent: 'center' },
  ring: { borderWidth: 2, borderColor: colors.ink },
  t: { fontFamily: fonts.bold, color: colors.cream },
});
