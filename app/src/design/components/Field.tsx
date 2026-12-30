import { Ref, useEffect, useReducer, useRef } from 'react';
import { StyleSheet, TextInput, TextInputProps, type TextInputSubmitEditingEvent } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { colors } from '../tokens';
import { fonts, MAX_FONT_SCALE } from '../typography';
import { Text } from './Text';

type Props = TextInputProps & {
  label?: string;
  hint?: string;
  inputRef?: Ref<TextInput>;
  /** Change this number to shake the field once, for a wrong code (playbook B7). */
  shakeKey?: number;
};

export function Field({ label, hint, style, inputRef, shakeKey, onSubmitEditing, ...rest }: Props) {
  // Return can arrive before the last letters (or an autocorrection) reach the screen's state. Then the
  // screen gets the full text first, and the submit runs after it has rendered with that text.
  const late = useRef<TextInputSubmitEditingEvent | null>(null);
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const e = late.current;
    if (!e) return;
    late.current = null;
    onSubmitEditing?.(e);
  });
  function submit(e: TextInputSubmitEditingEvent) {
    const text = e.nativeEvent.text;
    if (rest.value === undefined || typeof text !== 'string' || text === rest.value) return onSubmitEditing?.(e);
    late.current = e;
    rest.onChangeText?.(text);
    rerender();
  }
  const reduce = useReducedMotion();
  const x = useSharedValue(0);
  useEffect(() => {
    if (!shakeKey || reduce) return;
    x.set(withSequence(
      withTiming(-8, { duration: 50 }), withTiming(8, { duration: 70 }), withTiming(-6, { duration: 70 }),
      withTiming(6, { duration: 70 }), withTiming(-3, { duration: 60 }), withTiming(0, { duration: 60 }),
    ));
  }, [shakeKey, reduce, x]);
  const shake = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  return (
    <Animated.View style={[{ gap: 6 }, shake]}>
      {label ? <Text variant="label">{label}</Text> : null}
      <TextInput
        ref={inputRef as never}
        accessibilityLabel={label}
        placeholderTextColor={colors.dust}
        selectionColor={colors.emerald}
        keyboardAppearance="dark"
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        style={[styles.input, style]}
        {...rest}
        onSubmitEditing={onSubmitEditing ? submit : undefined}
      />
      {hint ? <Text variant="caption">{hint}</Text> : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 50, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, color: colors.cream,
    fontFamily: fonts.regular, fontSize: 16, paddingHorizontal: 14, paddingVertical: 12,
  },
});
