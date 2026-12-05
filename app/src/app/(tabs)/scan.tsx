import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Card } from '@/design/components/Card';
import { Icon, type IconName } from '@/design/components/Icon';
import { Press } from '@/design/components/Press';
import { Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { colors } from '@/design/tokens';
import { fonts } from '@/design/typography';
import { OFF_ATTRIBUTION } from '@/lib/barcode';
import { LIBRARY_ATTRIBUTION } from '@/lib/drink-library';
import { useStore } from '@/state/store';

function Action({ icon, title, body, onPress, hint }: { icon: IconName; title: string; body: string; onPress: () => void; hint: string }) {
  return (
    <Press onPress={onPress} accessibilityLabel={title} accessibilityHint={hint} style={styles.action}>
      <View style={styles.iconTile}>
        <Icon name={icon} size={28} color={colors.brass} strokeWidth={1.8} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.title}>{title}</Text>
        <Text variant="secondary">{body}</Text>
      </View>
      <Icon name="chevronRight" size={18} color={colors.dust} />
    </Press>
  );
}

/** Scan tab: add a bottle from a photo of its label, by barcode or by name, or update how full your bottles are. */
export default function ScanTab() {
  const barCount = useStore((s) => s.bar.length);
  return (
    <Screen inTabs>
      <Text variant="title" accessibilityRole="header">Scan</Text>
      <Text variant="secondary">Add bottles to your bar in a few seconds.</Text>

      <View style={styles.list}>
        <Action
          icon="camera"
          title="Snap a bottle"
          body="Take a photo of the front label. We find the bottle for you."
          hint="Opens the camera"
          onPress={() => router.push({ pathname: '/add-bottle', params: { scan: 'photo' } })}
        />
        <Action
          icon="barcode"
          title="Scan a barcode"
          body="Point the camera at the barcode. New one? Pick the bottle once and we remember it."
          hint="Opens the camera"
          onPress={() => router.push({ pathname: '/add-bottle', params: { scan: '1' } })}
        />
        <Action icon="search" title="Type a bottle name" body="Bottles show up as you type. Or add your own." hint="Opens Add a bottle" onPress={() => router.push('/add-bottle')} />
        {barCount ? (
          <Action icon="glass" title="Update how full they are" body={`Check the ${barCount === 1 ? 'bottle' : `${barCount} bottles`} on your bar.`} hint="Opens the bar check" onPress={() => router.push('/weekend-check')} />
        ) : null}
      </View>

      <Card tinted>
        <Text variant="h3">Tip</Text>
        <Text variant="secondary">Fill the frame with the front label in good light. Your photo stays on your phone and becomes the bottle&apos;s picture. If we can&apos;t find the bottle, type the name instead.</Text>
      </Card>
      <Text variant="caption" style={styles.center}>{OFF_ATTRIBUTION} {LIBRARY_ATTRIBUTION}</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12, marginTop: 8 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: '#1B1214', minHeight: 88 },
  iconTile: { width: 52, height: 52, borderRadius: 14, backgroundColor: colors.iconTile, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.bold, fontSize: 17, color: colors.cream },
  center: { textAlign: 'center' },
});
