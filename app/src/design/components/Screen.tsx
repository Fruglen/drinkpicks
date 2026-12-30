import { router } from 'expo-router';
import { createContext, ReactNode, useCallback, useEffect, useRef } from 'react';
import { Keyboard, KeyboardAvoidingView, RefreshControlProps, ScrollView, StyleProp, StyleSheet, TextInput, View, ViewStyle, type ScrollViewInstance, type ViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { READABLE, useLayout } from '../layout';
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
  /** Lets a screen scroll itself, e.g. to lift a search box above the keyboard. */
  scrollRef?: React.RefObject<ScrollViewInstance | null>;
};

/** Scrolls the screen up until this view (a search box and its list) is clear of the keyboard, but never past its own top. */
export const LiftContext = createContext<((view: ViewInstance | null) => void) | null>(null);

export function Screen({ children, footer, bleedTop, scroll = true, contentStyle, refreshControl, inTabs, scrollRef }: Props) {
  const insets = useSafeAreaInsets();
  const { wide } = useLayout();
  const column = wide ? styles.column : null;
  const pad = { paddingTop: bleedTop ? 0 : insets.top + 8, paddingBottom: footer || inTabs ? 24 : insets.bottom + 24 };

  // When the keyboard opens, scroll the text box being typed in above the keyboard and the footer button,
  // so people can see what they type (e.g. "Suggest a drink" near the bottom of a party).
  const own = useRef<ScrollViewInstance | null>(null);
  const inner = scrollRef ?? own;
  const scrollY = useRef(0);
  const footerH = useRef(0);
  useEffect(() => {
    if (!scroll) return;
    const sub = Keyboard.addListener('keyboardDidShow', (e) => {
      const input = TextInput.State.currentlyFocusedInput?.() as unknown as { measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void } | null;
      if (!input?.measureInWindow || !inner.current) return;
      const sv = inner.current;
      input.measureInWindow((_x, y, _w, h) => {
        const visibleBottom = e.endCoordinates.screenY - footerH.current - 16;
        const over = y + h - visibleBottom;
        if (over > 0) sv.scrollTo({ y: scrollY.current + over, animated: true });
      });
    });
    return () => sub.remove();
  }, [scroll, inner]);

  const top = insets.top + 8;
  const lift = useCallback((view: ViewInstance | null) => {
    const keyboard = Keyboard.metrics();
    if (!view || !keyboard) return;
    view.measureInWindow((_x, y, _w, h) => {
      const by = Math.min(y + h - (keyboard.screenY - footerH.current - 8), y - top);
      if (by > 0) inner.current?.scrollTo({ y: scrollY.current + by, animated: true });
    });
  }, [inner, top]);

  const body = scroll ? (
    <ScrollView
      ref={inner}
      onScroll={(e) => (scrollY.current = e.nativeEvent.contentOffset.y)}
      scrollEventThrottle={32}
      style={styles.fill}
      contentContainerStyle={[styles.content, column, pad, contentStyle]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      refreshControl={refreshControl}
      showsVerticalScrollIndicator={false}>
      <LiftContext.Provider value={lift}>{children}</LiftContext.Provider>
    </ScrollView>
  ) : (
    <View style={[styles.fill, styles.content, column, pad, contentStyle]}>{children}</View>
  );
  return (
    <KeyboardAvoidingView style={styles.root} behavior="padding">
      {body}
      {footer ? (
        <View style={[styles.footer, { paddingBottom: inTabs ? 12 : Math.max(insets.bottom, 16) }]} onLayout={(e) => (footerH.current = e.nativeEvent.layout.height)}>
          <View style={[styles.footerInner, column]}>{footer}</View>
        </View>
      ) : null}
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
  // Wide windows (iPad): one centered readable column instead of lines that run edge to edge.
  column: { width: '100%', maxWidth: READABLE, alignSelf: 'center' },
  footer: { paddingTop: 12, backgroundColor: colors.ink, borderTopWidth: 1, borderTopColor: colors.tabBarBorder },
  footerInner: { paddingHorizontal: 20, gap: 10 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, alignSelf: 'flex-start', paddingRight: 8 },
  backLabel: { fontFamily: fonts.semibold, fontSize: 15, color: colors.brass },
});
