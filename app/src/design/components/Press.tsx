import { ReactNode } from 'react';
import { Pressable, PressableProps, StyleProp, StyleSheet, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

type Props = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
  /** Scale on press. Brief: 0.97. */
  scaleTo?: number;
};

/** Pressable with the Drinkpicks press feel: scale 0.97, skipped when Reduce Motion is on. */
export function Press({ style, children, scaleTo = 0.97, onPressIn, onPressOut, accessibilityRole = 'button', ...rest }: Props) {
  const reduce = useReducedMotion();
  const scale = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  // Flex and self-alignment size the touch target in its parent, so they go on the Pressable.
  // Everything else styles the scaled inner view.
  const { flex, flexGrow, flexShrink, flexBasis, alignSelf, ...inner } = StyleSheet.flatten(style) ?? {};
  const outer = { flex, flexGrow, flexShrink, flexBasis, alignSelf };
  return (
    <Pressable
      style={outer}
      accessibilityRole={accessibilityRole}
      onPressIn={(e) => {
        if (!reduce) scale.set(withTiming(scaleTo, { duration: 90 }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        if (!reduce) scale.set(withTiming(1, { duration: 140 }));
        onPressOut?.(e);
      }}
      {...rest}>
      <Animated.View style={[inner, anim]}>{children}</Animated.View>
    </Pressable>
  );
}
