import { useWindowDimensions } from 'react-native';
import { ShelfGrid } from '@/design/components/Bottle';
import { Screen } from '@/design/components/Screen';
import { Text } from '@/design/components/Text';
import { useStore } from '@/state/store';

export default function BarTab() {
  const bar = useStore((s) => s.bar);
  const { width } = useWindowDimensions();
  return (
    <Screen inTabs>
      <Text variant="title" accessibilityRole="header">My Bar</Text>
      <ShelfGrid bottles={bar} width={width} />
    </Screen>
  );
}
