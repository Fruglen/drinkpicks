// The lock screen over the whole app, and a plain cover in the app switcher so the bar,
// parties and friends don't show in the snapshot. Only when App Lock is on.
import { useEffect, useRef, useState } from 'react';
import { AppState, Image, StyleSheet, View } from 'react-native';
import { Button } from '@/design/components/Button';
import { Text } from '@/design/components/Text';
import { colors } from '@/design/tokens';
import { isLockOn, shouldRelock, unlock, unlockName } from '@/lib/app-lock';
import { useQuery } from '@/state/useQuery';

const MARK = require('../../../assets/brand/splash-mark.png');

export function AppLock({ enabled }: { enabled: boolean }) {
  const on = useQuery((db) => isLockOn(db), []);
  if (!enabled) return null;
  // Still reading the setting: a plain cover so nothing flashes before the lock.
  if (on === undefined) return <View style={styles.full} />;
  // Locked from the start only when the app opened with App Lock already on.
  return <Gate on={on} />;
}

function Gate({ on }: { on: boolean }) {
  const [locked, setLocked] = useState(on);
  const [covered, setCovered] = useState(false);
  const [label, setLabel] = useState('Face ID');
  const [asking, setAsking] = useState(false);
  const away = useRef<number | null>(null);
  const tried = useRef(false);
  const onRef = useRef(on);

  useEffect(() => {
    onRef.current = on;
  }, [on]);

  useEffect(() => {
    unlockName().then(setLabel).catch(() => {});
  }, []);

  async function ask() {
    setAsking(true);
    const ok = await unlock();
    setAsking(false);
    if (ok) setLocked(false);
  }

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (!onRef.current) return;
      if (s === 'background') away.current = Date.now();
      setCovered(s !== 'active');
      if (s === 'active') {
        if (shouldRelock(away.current, Date.now())) {
          tried.current = false;
          setLocked(true);
        }
        away.current = null;
      }
    });
    return () => sub.remove();
  }, []);

  // Ask once by itself each time it locks; after that the button asks.
  useEffect(() => {
    if (on && locked && !covered && !tried.current) {
      tried.current = true;
      ask();
    }
  }, [on, locked, covered]);

  if (!on || (!locked && !covered)) return null;

  return (
    <View style={styles.full} accessibilityViewIsModal>
      <Image source={MARK} style={styles.mark} resizeMode="contain" accessibilityIgnoresInvertColors />
      {locked && !covered ? (
        <View style={styles.box}>
          <Text variant="h2" accessibilityRole="header" style={{ textAlign: 'center' }}>
            Drinkpicks is locked
          </Text>
          <Text variant="secondary" style={{ textAlign: 'center' }}>
            {`Use ${label} to open your bar.`}
          </Text>
          <Button label={`Unlock with ${label}`} onPress={ask} loading={asking} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  full: { ...StyleSheet.absoluteFill, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 28, zIndex: 1000 },
  mark: { width: 120, height: 120 },
  box: { alignSelf: 'stretch', gap: 12 },
});
