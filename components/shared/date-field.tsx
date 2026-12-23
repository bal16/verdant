import { BottomSheetModal } from "@gorhom/bottom-sheet";
import Ionicons from "@react-native-vector-icons/ionicons";
import { useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { useBottomSheetBackHandler } from "@/hooks/useBottomSheetBackHandler";
import { useThemeColor } from "@/lib/colors";
import { cn } from "@/lib/utils";
import { useSettingsStore } from "@/store/useSettingsStore";
import { DateFieldSheet } from "@/components/shared/date-field-sheet";
import { Text } from "@/components/ui/text";

export type DateFieldMode = "single" | "month" | "range";

export interface DateRangeValue {
  start: Date | null;
  end: Date | null;
}

export interface DateFieldProps {
  mode: DateFieldMode;
  value?: Date | null;
  rangeStart?: Date | null;
  rangeEnd?: Date | null;
  onChange?: (date: Date) => void;
  onRangeChange?: (range: DateRangeValue | null) => void;
  formatDate?: (date: Date) => string;
  placeholder?: string;
  className?: string;
  triggerClassName?: string;
  showIcon?: boolean;
  iconPosition?: "left" | "right";
  accessibilityLabel?: string;
  min?: Date;
  max?: Date;
}

// Trigger plus bottom sheet for single dates, month picking, and ranges.
// The sheet itself lives in DateFieldSheet so screen level owners can
// present it outside other sheets without nested modal token issues.
export const DateField = ({
  mode,
  value,
  rangeStart,
  rangeEnd,
  onChange,
  onRangeChange,
  formatDate,
  placeholder,
  className,
  triggerClassName,
  showIcon = true,
  iconPosition = "right",
  accessibilityLabel,
  min,
  max,
}: DateFieldProps) => {
  const sheetRef = useRef<BottomSheetModal>(null);
  const mutedColor = useThemeColor("--muted-foreground");
  const language = useSettingsStore((s) => s.language);
  const locale = language === "id" ? "id-ID" : "en-US";
  useBottomSheetBackHandler(sheetRef);
  const [resetKey, setResetKey] = useState(0);

  const openSheet = () => {
    setResetKey((key) => key + 1);
    sheetRef.current?.present();
  };

  const format = (date: Date) =>
    formatDate
      ? formatDate(date)
      : date.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });

  const label =
    mode === "range"
      ? rangeStart && rangeEnd
        ? `${format(rangeStart)} – ${format(rangeEnd)}`
        : rangeStart
          ? `${format(rangeStart)} –`
          : (placeholder ?? "")
      : value
        ? format(value)
        : (placeholder ?? "");

  return (
    <View className={cn("flex-1", className)}>
      <Pressable
        onPress={openSheet}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        className={cn(
          "flex-row items-center justify-between min-h-11 px-3 rounded-lg border border-input bg-background active:opacity-70",
          triggerClassName,
        )}
      >
        {showIcon && iconPosition === "left" ? (
          <Ionicons
            name="calendar-outline"
            size={16}
            color={mutedColor}
            style={{ marginRight: 6 }}
          />
        ) : null}
        <Text variant="p" className="text-sm font-medium flex-1 min-w-0" numberOfLines={1}>
          {label}
        </Text>
        {showIcon && iconPosition === "right" ? (
          <Ionicons name="calendar-outline" size={16} color={mutedColor} />
        ) : null}
      </Pressable>
      <DateFieldSheet
        ref={sheetRef}
        mode={mode}
        resetKey={resetKey}
        locale={locale}
        initialDate={value ?? null}
        initialRangeStart={rangeStart ?? null}
        initialRangeEnd={rangeEnd ?? null}
        onPickSingle={(date) => onChange?.(date)}
        onPickMonth={(date) => onChange?.(date)}
        onApplyRange={(range) => onRangeChange?.(range)}
        onResetRange={() => onRangeChange?.(null)}
        min={min}
        max={max}
      />
    </View>
  );
};
