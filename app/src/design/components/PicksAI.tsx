import { StyleSheet, View } from 'react-native';
import { isDemoAI } from '@/lib/ai-client';
import { colors } from '../tokens';
import { fonts } from '../typography';
import { Icon } from './Icon';
import { Text } from './Text';

/** Champagne sparkle + "Picks AI". Every AI-made suggestion carries it. Shows "Demo AI" in demo mode. */
export function PicksAILabel({ demoTag = true }: { demoTag?: boolean }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={isDemoAI() && demoTag ? 'Picks AI, demo mode' : 'Picks AI'}>
      <Icon name="sparkle" size={16} color={colors.champagne} strokeWidth={2} />
      <Text style={styles.label}>Picks AI</Text>
      {demoTag && isDemoAI() ? (
        <View style={styles.demo}>
          <Text style={styles.demoText}>Demo AI</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { fontFamily: fonts.bold, fontSize: 13, letterSpacing: 0.26, color: colors.champagne },
  demo: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, borderWidth: 1, borderColor: colors.oxbloodDark, backgroundColor: colors.iconTile },
  demoText: { fontFamily: fonts.semibold, fontSize: 11, color: colors.dust },
});
