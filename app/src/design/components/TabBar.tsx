import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { selectHaptic } from '@/lib/feel';
import { useLayout } from '../layout';
import { colors } from '../tokens';
import { fonts } from '../typography';
import { Icon, IconName } from './Icon';
import { Press } from './Press';
import { Text } from './Text';

const TABS: Record<string, { label: string; icon: IconName; a11y?: string }> = {
  bar: { label: 'My Bar', icon: 'bottle' },
  parties: { label: 'Parties', icon: 'glass' },
  scan: { label: 'Scan', icon: 'camera', a11y: 'Snap or scan a bottle' },
  friends: { label: 'Friends', icon: 'friends' },
  restock: { label: 'Restock', icon: 'bag' },
};

/** Tab bar from the prototype: center Scan is a 52pt burgundy circle raised 22pt. */
export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  // On a wide iPad window the five tabs stay grouped in the middle instead of spreading edge to edge.
  const { width, wide } = useLayout();
  const side = wide ? Math.max(6, (width - 620) / 2) : 6;
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 12), paddingHorizontal: side }]} accessibilityRole="tablist">
      {state.routes.map((route, index) => {
        const meta = TABS[route.name];
        if (!meta) return null;
        const focused = state.index === index;
        const onPress = () => {
          const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) {
            selectHaptic();
            navigateToTab(route.key);
          }
        };
        const color = focused ? colors.brass : colors.dust;
        if (route.name === 'scan') {
          return (
            <Press key={route.key} onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={meta.a11y} style={styles.tab}>
              <View style={styles.scanCircle}>
                <Icon name="camera" size={26} color={colors.cream} strokeWidth={2} />
              </View>
              <Text style={[styles.label, { color: colors.brass }]}>{meta.label}</Text>
            </Press>
          );
        }
        return (
          <Press key={route.key} onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={meta.label} style={styles.tab}>
            <Icon name={meta.icon} size={24} color={color} strokeWidth={1.8} />
            <Text style={[styles.label, { color }]}>{meta.label}</Text>
          </Press>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-end',
    backgroundColor: colors.tabBar,
    borderTopWidth: 1,
    borderTopColor: colors.tabBarBorder,
    paddingTop: 6,
    paddingHorizontal: 6,
  },
  tab: { minWidth: 64, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 3 },
  label: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 15 },
  scanCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    marginTop: -22,
    backgroundColor: colors.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 4 },
  },
});
