// "Please update". Checks on launch and each time the app comes back to the front (at most every
// few hours). A newer version gets a small card at the bottom that can be put off; a version we no
// longer support gets a full screen with one button to the App Store.
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, Image, Linking, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/design/components/Button';
import { Text } from '@/design/components/Text';
import { colors, radius, space } from '@/design/tokens';
import { decideUpdate, type UpdateDecision } from '@/lib/app-update';
import { currentVersion, loadPolicy, readSnooze, snooze, STORE_URL, STORE_WEB_URL } from './policy';

const MARK = require('../../../assets/brand/splash-mark.png');
const RECHECK_MS = 4 * 60 * 60 * 1000;

async function openStore() {
  const ok = await Linking.canOpenURL(STORE_URL).catch(() => false);
  await Linking.openURL(ok ? STORE_URL : STORE_WEB_URL).catch(() => {});
}

export function UpdateGate({ enabled }: { enabled: boolean }) {
  const [decision, setDecision] = useState<UpdateDecision>({ kind: 'none' });
  const [message, setMessage] = useState<string | null>(null);
  const lastCheck = useRef(0);

  const check = useCallback(async () => {
    if (Date.now() - lastCheck.current < RECHECK_MS && lastCheck.current !== 0) return;
    lastCheck.current = Date.now();
    try {
      const [policy, snoozed] = await Promise.all([loadPolicy(), readSnooze()]);
      setMessage(policy.message);
      setDecision(decideUpdate(currentVersion(), policy, snoozed, Date.now()));
    } catch {
      setDecision({ kind: 'none' });
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    // First check after this render, so the app opens without waiting on the network.
    const first = setTimeout(() => void check(), 0);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void check();
    });
    return () => {
      clearTimeout(first);
      sub.remove();
    };
  }, [enabled, check]);

  if (!enabled || decision.kind === 'none') return null;
  if (decision.kind === 'hard') return <HardScreen message={message} />;
  return (
    <SoftCard
      latest={decision.latest}
      message={message}
      onLater={() => {
        void snooze(decision.latest);
        setDecision({ kind: 'none' });
      }}
    />
  );
}

function HardScreen({ message }: { message: string | null }) {
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility('An update is needed to keep using Drinkpicks.');
  }, []);
  return (
    <View style={styles.full} accessibilityViewIsModal>
      <Image source={MARK} style={styles.mark} resizeMode="contain" accessibilityIgnoresInvertColors />
      <View style={styles.box}>
        <Text variant="title" accessibilityRole="header" style={styles.center}>
          Time for an update
        </Text>
        <Text variant="secondary" style={styles.center}>
          {message ?? 'This version of Drinkpicks is no longer supported. Update to keep your bar, parties and friends in sync. Your bar stays on this phone.'}
        </Text>
      </View>
      <Button label="Update on the App Store" onPress={openStore} style={styles.wide} accessibilityHint="Opens the App Store" />
    </View>
  );
}

function SoftCard({ latest, message, onLater }: { latest: string; message: string | null; onLater: () => void }) {
  const insets = useSafeAreaInsets();
  const [rise] = useState(() => new Animated.Value(0));

  useEffect(() => {
    let reduce = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((r) => (reduce = r))
      .finally(() => {
        Animated.timing(rise, { toValue: 1, duration: reduce ? 0 : 420, easing: Easing.bezier(0.2, 0.9, 0.25, 1), useNativeDriver: true }).start();
      });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }, [rise]);

  const style = {
    opacity: rise,
    transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }],
  };

  return (
    <View style={styles.dock} pointerEvents="box-none">
      <Animated.View style={[styles.card, { marginBottom: insets.bottom + space.md }, style]} accessibilityRole="alert">
        <View style={styles.row}>
          <Image source={MARK} style={styles.icon} resizeMode="contain" accessibilityIgnoresInvertColors />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="h3">{`Drinkpicks ${latest} is here`}</Text>
            <Text variant="secondary">{message ?? 'New bottles, fixes and a smoother bar. Update in a few seconds.'}</Text>
          </View>
        </View>
        <View style={styles.actions}>
          <Button label="Not now" kind="ghost" small onPress={onLater} style={{ flex: 1 }} />
          <Button label="Update" small onPress={openStore} style={{ flex: 1 }} accessibilityHint="Opens the App Store" />
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  full: { ...StyleSheet.absoluteFill, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 28, zIndex: 1001 },
  mark: { width: 112, height: 112 },
  box: { alignSelf: 'stretch', gap: 12 },
  center: { textAlign: 'center' },
  wide: { alignSelf: 'stretch' },
  dock: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end', paddingHorizontal: space.lg, zIndex: 999 },
  card: {
    backgroundColor: colors.raised,
    borderRadius: radius.card + 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    padding: space.lg,
    gap: space.md,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 12,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  icon: { width: 44, height: 44, borderRadius: 10 },
  actions: { flexDirection: 'row', gap: space.sm },
});
