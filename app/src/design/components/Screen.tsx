import { router } from 'expo-router';
import { ReactNode } from 'react';
import { KeyboardAvoidingView, RefreshControlProps, ScrollView, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../tokens';
import { fonts } from '../typography';
import { Icon } from './Icon';
import { Press } from './Press';
import { Text } from './Text';

type Props = {
  children: ReactNode;
  footer?: ReactNode;
  /** Full-bleed top content (hero photo). Removes top padding. */
  bleedTop?: boolean;
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  refreshControl?: React.ReactElement<RefreshControlProps>;
  /** Screens inside tabs: no bottom inset (the tab bar has it). */
  inTabs?: boolean;
};

export function Screen({ children, footer, bleedTop, scroll = true, contentStyle, refreshControl, inTabs }: Props) {
  const insets = useSafeAreaInsets();
  const pad = { paddingTop: bleedTop ? 0 : insets.top + 8, paddingBottom: footer || inTabs ? 24 : insets.bottom + 24 };
  const body = scroll ? (
    <ScrollView
      style={styles.fill}
      contentContainerStyle={[styles.content, pad, contentStyle]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      refreshControl={refreshControl}
      showsVerticalScrollIndicator={false}>
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.fill, styles.content, pad, contentStyle]}>{children}</View>
  );
  return (
    <KeyboardAvoidingView style={styles.root} behavior="padding">
      {body}
      {footer ? <View style={[styles.footer, { paddingBottom: inTabs ? 12 : Math.max(insets.bottom, 16) }]}>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
}

/** Back link: chevron + label, 44pt min height. */
export function BackLink({ label, onPress }: { label: string; onPress?: () => void }) {
  return (
    <Press
      onPress={onPress ?? (() => (router.canGoBack() ? router.back() : router.replace('/bar')))}
      accessibilityLabel={`Back to ${label}`}
      style={styles.back}>
      <Icon name="back" size={20} color={colors.brass} strokeWidth={2.2} />
      <Text style={styles.backLabel}>{label}</Text>
    </Press>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ink },
  fill: { flex: 1 },
  content: { paddingHorizontal: 20, gap: 18 },
  footer: { paddingHorizontal: 20, paddingTop: 12, gap: 10, backgroundColor: colors.ink, borderTopWidth: 1, borderTopColor: colors.tabBarBorder },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, alignSelf: 'flex-start', paddingRight: 8 },
  backLabel: { fontFamily: fonts.semibold, fontSize: 15, color: colors.brass },
});
