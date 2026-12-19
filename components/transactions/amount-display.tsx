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
}

export const AmountDisplay = ({
  transactionType,
  currencySymbol,
  formattedNumber,
  validationError,
}: AmountDisplayProps) => {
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
    <View className="items-center px-4 pt-3 pb-2 border-b border-border">
      <View className="flex-row items-baseline space-x-2">
        <Text className={`text-2xl font-semibold ${amountColor}`}>{currencySymbol}</Text>
        <View className="flex-row items-center space-x-1">
          <Text
            className={`text-5xl font-bold tracking-tight ${amountColor}`}
            style={{ fontVariant: ["tabular-nums"] }}
          >
            {formattedNumber}
          </Text>
          <ReanimatedBlink>
            <View className={`w-[2px] h-10 rounded-full ${caretColor}`} />
          </ReanimatedBlink>
        </View>
      </View>
      {validationError && (
        <Text className="mt-1 text-sm font-medium text-destructive">{validationError}</Text>
      )}
    </View>
  );
};
