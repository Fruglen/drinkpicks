import { BackLink, Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';

// Placeholder so links work. The full screen is the next M1 step.
export default function Placeholder() {
  return (
    <Screen>
      <BackLink label="Back" />
      <Text variant="title" accessibilityRole="header">
        What can I make?
      </Text>
      <Text variant="secondary">This screen is being built next.</Text>
    </Screen>
  );
}
