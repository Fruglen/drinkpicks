// Keeps the shared household bar in step: when the app comes to the front, a few seconds after
// any change on this phone, and once a minute while it is open. Quiet when offline or not in one.
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { syncHousehold } from '@/lib/household';
import { useStore } from '@/state/store';

let running: Promise<void> | null = null;

/** Swaps changes now. Refreshes the screens when another phone changed something. */
export function syncHouseholdNow(): Promise<void> {
  if (running) return running;
  running = (async () => {
    const db = useStore.getState().db;
    if (!db) return;
    const r = await syncHousehold(db).catch(() => null);
    if (r && r.pulled > 0) await useStore.getState().refresh();
  })().finally(() => {
    running = null;
  });
  return running;
}

export function useHouseholdSync(on: boolean) {
  const version = useStore((s) => s.version);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!on) return;
    void syncHouseholdNow();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void syncHouseholdNow();
    });
    const every = setInterval(() => {
      if (AppState.currentState === 'active') void syncHouseholdNow();
    }, 60_000);
    return () => {
      sub.remove();
      clearInterval(every);
    };
  }, [on]);

  // A few seconds after a change on this phone.
  useEffect(() => {
    if (!on) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void syncHouseholdNow(), 3000);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [on, version]);
}
