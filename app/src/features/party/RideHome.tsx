import { Linking, StyleSheet, View } from 'react-native';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Icon } from '@/design/components/Icon';
import { Text } from '@/design/components/Text';
import { colors } from '@/design/tokens';
import { RIDE_NAME, rideTime, rideUrl, type Ride } from '@/lib/links';

/** On party day: one tap to book a ride home. Hidden the rest of the time. */
export function RideHome({ startsAt, now }: { startsAt: string; now: number }) {
  if (!rideTime(startsAt, now)) return null;
  const open = (r: Ride) => Linking.openURL(rideUrl(r)).catch(() => {});
  return (
    <Card tinted>
      <View style={styles.head}>
        <Icon name="car" size={22} color={colors.brass} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="h3">Get home safe</Text>
          <Text variant="caption" style={{ color: colors.heroSub }}>Been drinking? Book a ride. Never drink and drive.</Text>
        </View>
      </View>
      <View style={styles.buttons}>
        {(['uber', 'lyft'] as const).map((r) => (
          <View key={r} style={{ flex: 1 }}>
            <Button kind="secondary" small label={RIDE_NAME[r]} onPress={() => open(r)} accessibilityLabel={`Book a ride home with ${RIDE_NAME[r]}`} />
          </View>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  buttons: { flexDirection: 'row', gap: 10 },
});
