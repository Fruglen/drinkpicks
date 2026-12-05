import { useEffect, useState } from 'react';
import { Group } from '@/design/components/Rows';
import { toast } from '@/design/components/Toast';
import { ToggleRow } from '@/design/components/Toggle';
import { canLock, isLockOn, setLockOn, unlock, unlockName } from '@/lib/app-lock';
import { useStore } from '@/state/store';
import { useQuery } from '@/state/useQuery';

/** Settings switch for App Lock. Turning it on or off asks for Face ID first. */
export function LockSection() {
  const mutate = useStore((s) => s.mutate);
  const on = useQuery((db) => isLockOn(db), []) ?? false;
  const [name, setName] = useState('Face ID');

  useEffect(() => {
    unlockName().then(setName).catch(() => {});
  }, []);

  async function toggle(v: boolean) {
    if (v && !(await canLock())) {
      toast('Set up Face ID or a passcode in the iPhone Settings app first.', 'warn');
      return;
    }
    if (!(await unlock(v ? 'Turn on App Lock' : 'Turn off App Lock'))) return;
    await mutate((db) => setLockOn(db, v));
    toast(v ? `App Lock on. Drinkpicks asks for ${name} when you open it.` : 'App Lock off');
  }

  return (
    <Group>
      <ToggleRow label="App Lock" hint={`Ask for ${name} when you open Drinkpicks. Not again if you come back within a minute.`} value={on} onChange={toggle} last />
    </Group>
  );
}
