import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { Text } from "@/components/ui/text";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { convertIdrToDisplay, type Currency, formatDisplayAmount } from "@/lib/currency-utils";
import { cn } from "@/lib/utils";
import { useSettingsStore } from "@/store/useSettingsStore";

export interface AnimatedCurrencyTextProps {
  amount: number;
  isHidden: boolean;
  textClassName?: string;
}

const COUNT_UP_DURATION_MS = 450;
const FADE_IN_ANIMATION = FadeIn.duration(150);
const FADE_OUT_ANIMATION = FadeOut.duration(120);

// JS-driven interpolation: formatDisplayAmount uses Intl.NumberFormat, which
// must run on the JS thread; Reanimated worklets do not reliably provide Intl.
export const AnimatedCurrencyText = ({
  amount,
  isHidden,
  textClassName,
}: AnimatedCurrencyTextProps) => {
  const displayCurrency = useSettingsStore((state) => state.displayCurrency) as Currency;
  const exchangeRate = useSettingsStore((state) => state.exchangeRate);
  const isReducedMotionEnabled = useReducedMotion();
  const targetDisplay = convertIdrToDisplay(amount, displayCurrency, exchangeRate);

  const [displayValue, setDisplayValue] = useState(0);
  const displayValueRef = useRef(0);

  useEffect(() => {
    // Hidden and reduced-motion targets settle instantly: while masked there
    // is no visible counting, and reduced motion forbids the count-up.
    if (isHidden || isReducedMotionEnabled) {
      displayValueRef.current = targetDisplay;
      setDisplayValue(targetDisplay);
      return;
    }

    const startValue = displayValueRef.current;
    if (startValue === targetDisplay) {
      setDisplayValue(targetDisplay);
      return;
    }

    let animationFrameId = 0;
    let startTimestamp: number | null = null;
    const step = (timestamp: number) => {
      if (startTimestamp === null) startTimestamp = timestamp;
      const progress = Math.min((timestamp - startTimestamp) / COUNT_UP_DURATION_MS, 1);
      if (progress >= 1) {
        displayValueRef.current = targetDisplay;
        setDisplayValue(targetDisplay);
        return;
      }
      const easedProgress = 1 - Math.pow(1 - progress, 3);
      const nextValue = startValue + (targetDisplay - startValue) * easedProgress;
      displayValueRef.current = nextValue;
      setDisplayValue(nextValue);
      animationFrameId = requestAnimationFrame(step);
    };
    animationFrameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(animationFrameId);
  }, [targetDisplay, isReducedMotionEnabled, isHidden]);

  return (
    <View
      accessible
      accessibilityLabel={
        isHidden ? "********" : formatDisplayAmount(targetDisplay, displayCurrency)
      }
    >
      <View importantForAccessibility="no-hide-descendants">
        <Animated.View
          key={isHidden ? "hidden" : "visible"}
          entering={isReducedMotionEnabled ? undefined : FADE_IN_ANIMATION}
          exiting={isReducedMotionEnabled ? undefined : FADE_OUT_ANIMATION}
        >
          <Text
            variant="h2"
            className={cn("text-4xl font-bold", textClassName)}
            style={{ fontVariant: ["tabular-nums"] }}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
          >
            {isHidden ? "********" : formatDisplayAmount(displayValue, displayCurrency)}
          </Text>
        </Animated.View>
      </View>
    </View>
  );
};
