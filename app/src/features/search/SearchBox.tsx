import { useContext, useRef, type ReactNode } from 'react';
import { View, type ViewInstance } from 'react-native';
import { LiftContext } from '@/design/components/Screen';

/** A text box with its suggestions under it. When they show, the screen scrolls up so the keyboard does not cover them. */
export function SearchBox({ children, list }: { children: ReactNode; list: ReactNode }) {
  const lift = useContext(LiftContext);
  const box = useRef<ViewInstance>(null);
  return (
    <View ref={box} collapsable={false} style={{ gap: 8 }}>
      {children}
      {list ? <View style={{ gap: 6 }} onLayout={() => lift?.(box.current)}>{list}</View> : null}
    </View>
  );
}
