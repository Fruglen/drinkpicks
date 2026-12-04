import { Tabs } from 'expo-router/js-tabs';
import { TabBar } from '@/design/components/TabBar';
import { colors } from '@/design/tokens';

export default function TabsLayout() {
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.ink } }}>
      <Tabs.Screen name="bar" />
      <Tabs.Screen name="parties" />
      <Tabs.Screen name="scan" />
      <Tabs.Screen name="friends" />
      <Tabs.Screen name="restock" />
    </Tabs>
  );
}
