import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button } from '@/design/components/Button';
import { Card } from '@/design/components/Card';
import { Icon } from '@/design/components/Icon';
import { PicksAILabel } from '@/design/components/PicksAI';
import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { colors } from '@/design/tokens';
import { track } from '@/lib/analytics';
import { PURCHASES_ON } from '@/lib/flags';
import { Redirect } from 'expo-router';

// Purchases are OFF. Every feature is unlocked in TestFlight builds. StoreKit comes in M4
// behind one flag that stays off until Glen sets up the products himself.
const PRO = ['Unlimited AI shelf scans', 'Fill-level guesses', 'Run-out warnings', 'AI party planner'];

export default function Paywall() {
  if (!PURCHASES_ON) return <Redirect href="/settings" />;
  return <PaywallScreen />;
}

function PaywallScreen() {
  // The screen shows both Pro and Party Pass.
  useEffect(() => {
    track('pro_viewed');
    track('party_pass_viewed');
  }, []);
  return (
    <Screen>
      <BackLink label="Settings" />
      <View style={styles.head}>
        <PicksAILabel demoTag={false} />
        <Text variant="title" accessibilityRole="header">
          Drinkpicks Pro
        </Text>
        <Text variant="secondary">Everything is unlocked while we test. Nothing can be bought yet.</Text>
      </View>

      <Card>
        <View style={styles.list}>
          {PRO.map((p) => (
            <View key={p} style={styles.row}>
              <Icon name="check" size={18} color={colors.sage} />
              <Text variant="body">{p}</Text>
            </View>
          ))}
        </View>
      </Card>

      <Card>
        <Text variant="h3">Pro monthly</Text>
        <Text variant="secondary">$3.99 a month</Text>
        <Button label="Coming soon" disabled style={styles.btn} />
      </Card>
      <Card>
        <Text variant="h3">Pro yearly</Text>
        <Text variant="secondary">$29.99 a year</Text>
        <Button label="Coming soon" disabled style={styles.btn} />
      </Card>
      <Card>
        <Text variant="h3">Party Pass</Text>
        <Text variant="secondary">$4.99 for one big party</Text>
        <Button label="Coming soon" disabled style={styles.btn} />
      </Card>
      <Text variant="caption" style={styles.center}>
        Pro is the only thing you pay Drinkpicks for. It unlocks app features. Drinkpicks never sells alcohol.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: 6 },
  list: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  btn: { marginTop: 10 },
  center: { textAlign: 'center' },
});
