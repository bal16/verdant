import { type ReactNode, useEffect } from "react";
import { View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { Text } from "@/components/ui/text";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import type { TransactionType } from "@/hooks/useTransactionForm";

const ReanimatedBlink = ({ children }: { children: ReactNode }) => {
  const opacity = useSharedValue(1);
  const isReducedMotionEnabled = useReducedMotion();

  useEffect(() => {
    if (isReducedMotionEnabled) {
      opacity.value = 1;
      return;
    }
    opacity.value = withRepeat(withTiming(0.1, { duration: 500 }), -1, true);
  }, [opacity, isReducedMotionEnabled]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  if (isReducedMotionEnabled) {
    return <View>{children}</View>;
  }

  return <Animated.View style={animatedStyle}>{children}</Animated.View>;
};

export interface AmountDisplayProps {
  transactionType: TransactionType;
  currencySymbol: string;
  formattedNumber: string;
  validationError: string | null;
  /** Grows the amount typography on taller screens; 1 keeps the base size. */
  scale?: number;
}

export const AmountDisplay = ({
  transactionType,
  currencySymbol,
  formattedNumber,
  validationError,
  scale = 1,
}: AmountDisplayProps) => {
  const symbolFontSize = Math.round(24 * scale);
  const amountFontSize = Math.round(48 * scale);
  const caretHeight = Math.round(40 * scale);
  const amountColor =
    transactionType === "expense"
      ? "text-expense"
      : transactionType === "income"
        ? "text-income"
        : "text-primary";
  const caretColor =
    transactionType === "expense"
      ? "bg-expense"
      : transactionType === "income"
        ? "bg-income"
        : "bg-primary";

  return (
    <View className="items-center px-4 py-1.5">
      <View className="flex-row items-baseline gap-1">
        <Text
          className={`font-semibold ${amountColor}`}
          style={{ fontSize: symbolFontSize, lineHeight: Math.round(symbolFontSize * 1.25) }}
        >
          {currencySymbol}
        </Text>
        <View className="flex-row items-center space-x-1">
          <Text
            className={`font-bold tracking-tight ${amountColor}`}
            style={{
              fontSize: amountFontSize,
              lineHeight: Math.round(amountFontSize * 1.2),
              fontVariant: ["tabular-nums"],
            }}
          >
            {formattedNumber}
          </Text>
          <ReanimatedBlink>
            <View
              className={`w-[2px] rounded-full ${caretColor}`}
              style={{ height: caretHeight }}
            />
          </ReanimatedBlink>
        </View>
      </View>
      {validationError && (
        <Text className="mt-1 text-sm font-medium text-destructive">{validationError}</Text>
      )}
    </View>
  );
};
