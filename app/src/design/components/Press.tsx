import { ReactNode } from 'react';
import { Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';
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
  return (
    <Pressable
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
      <Animated.View style={[style, anim]}>{children}</Animated.View>
    </Pressable>
  );
}
