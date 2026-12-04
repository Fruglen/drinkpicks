import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { colors } from '../tokens';
import { fonts } from '../typography';
import { Icon } from './Icon';
import { Text } from './Text';

type ToastState = { message: string | null; tone: 'ok' | 'warn'; show: (m: string, tone?: 'ok' | 'warn') => void; hide: () => void };
export const useToast = create<ToastState>((set) => ({
  message: null,
  tone: 'ok',
  show: (message, tone = 'ok') => {
    set({ message, tone });
    AccessibilityInfo.announceForAccessibility(message);
  },
  hide: () => set({ message: null }),
}));
export const toast = (m: string, tone?: 'ok' | 'warn') => useToast.getState().show(m, tone);

export function ToastHost() {
  const { message, tone, hide } = useToast();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(hide, 2600);
    return () => clearTimeout(t);
  }, [message, hide]);
  if (!message) return null;
  return (
    <View pointerEvents="none" style={[styles.wrap, { bottom: insets.bottom + 96 }]}>
      <Animated.View entering={FadeInDown.duration(180)} exiting={FadeOutDown.duration(160)} style={styles.toast}>
        <Icon name={tone === 'ok' ? 'check' : 'info'} size={18} color={tone === 'ok' ? colors.sage : colors.wineRose} strokeWidth={2.4} />
        <Text style={styles.text}>{message}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 20, right: 20, alignItems: 'center' },
  toast: {
    flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 16,
    backgroundColor: colors.raised, borderWidth: 1, borderColor: colors.line, shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 12, shadowOffset: { width: 0, height: 6 },
  },
  text: { fontFamily: fonts.semibold, fontSize: 15, color: colors.cream, flexShrink: 1 },
});
