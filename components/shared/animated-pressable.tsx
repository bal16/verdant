import type { ReactNode } from "react";
import { Pressable, type StyleProp, type ViewStyle } from "react-native";
import Animated from "react-native-reanimated";
import { cssInterop } from "nativewind";
import { usePressAnimation } from "@/components/ui/animate";
import { useReducedMotion } from "@/hooks/useReducedMotion";

export interface AnimatedPressableProps
  extends Omit<React.ComponentPropsWithoutRef<typeof Pressable>, "children" | "style"> {
  children?: ReactNode;
  pressScale?: number;
  style?: StyleProp<ViewStyle>;
}

// Animated leaf: layout stays on the scaled element, unlike a wrapper view.
const AnimatedPressableComponent = Animated.createAnimatedComponent(Pressable);

export const AnimatedPressable = ({
  children,
  pressScale = 0.96,
  style,
  onPressIn,
  onPressOut,
  disabled,
  ...props
}: AnimatedPressableProps) => {
  const isReducedMotionEnabled = useReducedMotion();
  const shouldAnimatePress = !disabled && !isReducedMotionEnabled;
  const {
    animatedStyle,
    onPressIn: handlePressIn,
    onPressOut: handlePressOut,
  } = usePressAnimation(shouldAnimatePress ? pressScale : 1);

  const handlePressInMerged = (event: Parameters<NonNullable<typeof onPressIn>>[0]) => {
    handlePressIn();
    onPressIn?.(event);
  };

  const handlePressOutMerged = (event: Parameters<NonNullable<typeof onPressOut>>[0]) => {
    handlePressOut();
    onPressOut?.(event);
  };

  return (
    <AnimatedPressableComponent
      {...props}
      disabled={disabled}
      onPressIn={handlePressInMerged}
      onPressOut={handlePressOutMerged}
      style={[style, animatedStyle]}
    >
      {children}
    </AnimatedPressableComponent>
  );
};

// Register the wrapper so className becomes static style before the animated
// handle exists; registering the leaf would merge it in and drop static keys.
cssInterop(AnimatedPressable, { className: "style" });
