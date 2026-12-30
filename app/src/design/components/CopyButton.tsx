import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import { successHaptic } from '@/lib/feel';
import { Button } from './Button';

type Props = {
  /** What gets copied. */
  text: string;
  label?: string;
  doneLabel?: string;
  small?: boolean;
  kind?: 'primary' | 'secondary' | 'ghost';
  style?: StyleProp<ViewStyle>;
  /** Runs after the copy, for a toast or tracking. */
  onCopied?: () => void;
};

/** Copy button that turns into a check and "Copied" for 1.5 s, with a success tap (playbook B10). */
export function CopyButton({ text, label = 'Copy link', doneLabel = 'Copied', small, kind = 'secondary', style, onCopied }: Props) {
  const [done, setDone] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return (
    <Button
      small={small}
      kind={kind}
      style={style}
      icon={done ? 'check' : 'copy'}
      label={done ? doneLabel : label}
      accessibilityLabel={done ? doneLabel : label}
      onPress={async () => {
        await Clipboard.setStringAsync(text);
        successHaptic();
        setDone(true);
        onCopied?.();
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => setDone(false), 1500);
      }}
    />
  );
}
