import { ReactNode } from 'react';
import { Pressable, PressableProps, StyleProp, StyleSheet, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

type Props = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
  /** Scale on press. Brief: 0.97. */
  scaleTo?: number;
};

/** Pressable with the Drinkpicks press feel: scale 0.97 on press, a small spring back on release (playbook B11). Skipped when Reduce Motion is on. */
export function Press({ style, children, scaleTo = 0.97, onPressIn, onPressOut, accessibilityRole = 'button', ...rest }: Props) {
  const reduce = useReducedMotion();
  const scale = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  // Flex, self-alignment and absolute placement size and place the touch target in its parent,
  // so they go on the Pressable. Everything else styles the scaled inner view.
  const { flex, flexGrow, flexShrink, flexBasis, alignSelf, position, top, left, right, bottom, zIndex, ...inner } = StyleSheet.flatten(style) ?? {};
  const outer = { flex, flexGrow, flexShrink, flexBasis, alignSelf, position, top, left, right, bottom, zIndex };
  return (
    <Pressable
      style={outer}
      accessibilityRole={accessibilityRole}
      onPressIn={(e) => {
        if (!reduce) scale.set(withTiming(scaleTo, { duration: 90 }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        if (!reduce) scale.set(withSpring(1, { damping: 12, stiffness: 320, mass: 0.6 }));
        onPressOut?.(e);
      }}
      {...rest}>
      <Animated.View style={[inner, anim]}>{children}</Animated.View>
    </Pressable>
  );
}
