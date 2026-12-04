import { Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';

export default function ScanTab() {
  return (
    <Screen inTabs>
      <Text variant="title" accessibilityRole="header">Scan</Text>
      <Text variant="secondary">Coming in the next build step.</Text>
    </Screen>
  );
}
