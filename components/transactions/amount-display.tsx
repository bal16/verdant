import { type ReactNode, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AccessibilityInfo, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { DateField } from "@/components/shared/date-field";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import type { TransactionType } from "@/hooks/useTransactionForm";
import { useThemeColor } from "@/lib/colors";
import { useSettingsStore } from "@/store/useSettingsStore";

const ReanimatedBlink = ({ children }: { children: ReactNode }) => {
  const opacity = useSharedValue(1);
  const [isReducedMotionEnabled, setIsReducedMotionEnabled] = useState(false);

  useEffect(() => {
    let isMounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (isMounted) setIsReducedMotionEnabled(enabled);
    });
    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setIsReducedMotionEnabled,
    );
    return () => {
      isMounted = false;
      subscription.remove();
    };
  }, []);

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

const formatHumanDate = (
  date: Date,
  todayLabel: string,
  yesterdayLabel: string,
  locale: string,
) => {
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return todayLabel;
  if (date.toDateString() === yesterday.toDateString()) return yesterdayLabel;
  return date.toLocaleDateString(locale, { month: "short", day: "numeric" });
};

export interface AmountDisplayProps {
  transactionType: TransactionType;
  currencySymbol: string;
  formattedNumber: string;
  transactionDate: Date;
  setTransactionDate: (date: Date) => void;
  notes: string;
  setNotes: (notes: string) => void;
  validationError: string | null;
}

export const AmountDisplay = ({
  transactionType,
  currencySymbol,
  formattedNumber,
  transactionDate,
  setTransactionDate,
  notes,
  setNotes,
  validationError,
}: AmountDisplayProps) => {
  const { t } = useTranslation();
  const mutedColor = useThemeColor("--muted-foreground");
  const language = useSettingsStore((s) => s.language);
  const locale = language === "id" ? "id-ID" : "en-US";
  return (
    <View className="items-center py-5 border-b border-border">
      <View className="flex-row items-baseline space-x-2">
        <Text
          className={`text-2xl font-semibold ${
            transactionType === "expense"
              ? "text-expense"
              : transactionType === "income"
                ? "text-income"
                : "text-primary"
          }`}
        >
          {currencySymbol}
        </Text>
        <View className="flex-row items-center space-x-1">
          <Text
            className={`text-5xl font-bold tracking-tight ${
              transactionType === "expense"
                ? "text-expense"
                : transactionType === "income"
                  ? "text-income"
                  : "text-primary"
            }`}
            style={{ fontVariant: ["tabular-nums"] }}
          >
            {formattedNumber}
          </Text>
          <ReanimatedBlink>
            <View
              className={`w-[2px] h-10 rounded-full ${
                transactionType === "expense"
                  ? "bg-expense"
                  : transactionType === "income"
                    ? "bg-income"
                    : "bg-primary"
              }`}
            />
          </ReanimatedBlink>
        </View>
      </View>

      <View className="flex-row items-center gap-2 self-stretch px-4 mt-6">
        <DateField
          mode="single"
          value={transactionDate}
          onChange={setTransactionDate}
          formatDate={(date) => formatHumanDate(date, t("today"), t("yesterday"), locale)}
        />
        <Input
          value={notes}
          onChangeText={setNotes}
          accessibilityLabel="Note"
          placeholder={t("note_placeholder")}
          placeholderTextColor={mutedColor}
          returnKeyType="done"
          className="flex-1 px-4 min-h-[44px] text-sm border rounded-lg border-border bg-transparent"
        />
      </View>
      {validationError && (
        <Text className="mt-2 text-sm font-medium text-destructive">{validationError}</Text>
      )}
    </View>
  );
};
