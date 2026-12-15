import { useEffect, useRef } from "react";
import { View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { springs } from "@/components/ui/animate";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useThemeColor } from "@/lib/colors";

export interface PinDotsInputProps {
  filledCount: number;
  total?: number;
}

interface PinDotProps {
  isFilled: boolean;
  isReducedMotionEnabled: boolean;
  primaryColor: string;
}

// Two-layer dot: the outer Animated.View carries only the animated scale and
// the fixed size, with no className, because unregistered animated components
// get no NativeWind conversion on native; the inner plain View carries the
// visual classes and accessibility label.
const PinDot = ({ isFilled, isReducedMotionEnabled, primaryColor }: PinDotProps) => {
  const scale = useSharedValue(1);
  const wasFilledRef = useRef(isFilled);

  useEffect(() => {
    const wasFilled = wasFilledRef.current;
    wasFilledRef.current = isFilled;
    if (isReducedMotionEnabled) {
      scale.value = 1;
      return;
    }
    if (!isFilled) {
      scale.value = 1;
      return;
    }
    if (!wasFilled) {
      scale.value = 0.6;
      scale.value = withSpring(1, springs.snappy);
    }
  }, [isFilled, isReducedMotionEnabled, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={[animatedStyle, { width: 16, height: 16 }]}>
      <View
        style={{
          flex: 1,
          backgroundColor: isFilled ? primaryColor : undefined,
        }}
        accessibilityLabel={isFilled ? "filled" : "empty"}
        className={isFilled ? "rounded-full" : "rounded-full border border-border bg-muted"}
      />
    </Animated.View>
  );
};

export const PinDotsInput = ({ filledCount, total = 4 }: PinDotsInputProps) => {
  const primaryColor = useThemeColor("--primary");
  const isReducedMotionEnabled = useReducedMotion();

  return (
    <View className="flex-row items-center justify-center gap-4 py-2">
      {Array.from({ length: total }, (_, index) => (
        <PinDot
          key={index}
          isFilled={index < filledCount}
          isReducedMotionEnabled={isReducedMotionEnabled}
          primaryColor={primaryColor}
        />
      ))}
    </View>
  );
};
