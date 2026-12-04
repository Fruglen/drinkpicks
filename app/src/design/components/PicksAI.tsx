import { StyleSheet, View } from 'react-native';
import { isDemoAI } from '@/lib/ai-client';
import { colors } from '../tokens';
import { fonts } from '../typography';
import { Icon } from './Icon';
import { Text } from './Text';

/**
 * Champagne sparkle + "Picks". Every suggestion Drinkpicks makes carries it. It says "Picks AI"
 * only when the live AI (Gemini, through our Edge Functions) is on; the built-in suggestions are
 * plain rules on the phone, so they are not called AI.
 */
export function PicksAILabel(_props: { demoTag?: boolean }) {
  const label = isDemoAI() ? 'Picks' : 'Picks AI';
  return (
    <View style={styles.row} accessible accessibilityLabel={label}>
      <Icon name="sparkle" size={16} color={colors.champagne} strokeWidth={2} />
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { fontFamily: fonts.bold, fontSize: 13, letterSpacing: 0.26, color: colors.champagne },
});
