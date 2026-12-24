import { BottomSheetModal, useBottomSheetModal } from "@gorhom/bottom-sheet";
import Ionicons from "@react-native-vector-icons/ionicons";
import { forwardRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import { DateRangeValue } from "@/components/shared/date-field";
import { CalendarGrid } from "@/components/shared/calendar-grid";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { useThemeColor } from "@/lib/colors";
import { cn } from "@/lib/utils";

export type DateFieldSheetMode = "single" | "month" | "range";

export interface DateFieldSheetProps {
  mode: DateFieldSheetMode;
  locale: string;
  resetKey?: number;
  initialDate?: Date | null;
  initialRangeStart?: Date | null;
  initialRangeEnd?: Date | null;
  onPickSingle?: (date: Date) => void;
  onPickMonth?: (date: Date) => void;
  onApplyRange?: (range: DateRangeValue) => void;
  onResetRange?: () => void;
  onDismiss?: () => void;
  min?: Date;
  max?: Date;
}

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

const sameRange = (a: DateRangeValue, b: DateRangeValue) =>
  !!a.start &&
  !!a.end &&
  !!b.start &&
  !!b.end &&
  sameDay(a.start, b.start) &&
  sameDay(a.end, b.end);

const firstOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1);
const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const endOfDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);

// Sheet only, presented imperatively through the forwarded ref. Owners
// bump resetKey before presenting to re-seed temp state from initial props
// without remounting the modal.
export const DateFieldSheet = forwardRef<BottomSheetModal, DateFieldSheetProps>(
  (
    {
      mode,
      locale,
      resetKey = 0,
      initialDate,
      initialRangeStart,
      initialRangeEnd,
      onPickSingle,
      onPickMonth,
      onApplyRange,
      onResetRange,
      onDismiss,
      min,
      max,
    },
    ref,
  ) => {
    const { t } = useTranslation();
    const { dismiss } = useBottomSheetModal();
    const foregroundColor = useThemeColor("--foreground");
    const [viewingMonth, setViewingMonth] = useState<Date>(() =>
      firstOfMonth(initialDate ?? initialRangeStart ?? new Date()),
    );
    const [tempDate, setTempDate] = useState<Date>(() => startOfDay(initialDate ?? new Date()));
    const [tempRange, setTempRange] = useState<DateRangeValue>({
      start: initialRangeStart ?? null,
      end: initialRangeEnd ?? null,
    });

    // Adjust state during render when owners bump resetKey before
    // presenting: re-seeds temp state before commit so the presented
    // sheet never shows stale picks. An effect keyed on resetKey would
    // lag one commit behind and need suppressed exhaustive-deps.
    const [prevResetKey, setPrevResetKey] = useState(resetKey);
    if (resetKey !== prevResetKey) {
      setPrevResetKey(resetKey);
      setViewingMonth(firstOfMonth(initialDate ?? initialRangeStart ?? new Date()));
      setTempDate(startOfDay(initialDate ?? new Date()));
      setTempRange({ start: initialRangeStart ?? null, end: initialRangeEnd ?? null });
    }

    const today = startOfDay(new Date());
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const thisMonthRange: DateRangeValue = {
      start: firstOfMonth(today),
      end: endOfDay(new Date(today.getFullYear(), today.getMonth() + 1, 0)),
    };
    const lastMonthDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const lastMonthRange: DateRangeValue = {
      start: firstOfMonth(lastMonthDate),
      end: endOfDay(new Date(lastMonthDate.getFullYear(), lastMonthDate.getMonth() + 1, 0)),
    };
    const last7Range: DateRangeValue = {
      start: new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6),
      end: endOfDay(today),
    };

    const presetChip = (label: string, onPress: () => void, isActive = false) => (
      <Pressable
        key={label}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityState={{ selected: isActive }}
        className={cn(
          "h-9 flex-none items-center justify-center rounded-full border border-border bg-card px-3 active:bg-muted",
          isActive && "border-primary bg-primary/10",
        )}
      >
        <Text
          variant="small"
          className={cn("font-medium", isActive ? "text-primary" : "text-foreground")}
          numberOfLines={1}
        >
          {label}
        </Text>
      </Pressable>
    );

    const formatRangeDate = (date: Date) =>
      date.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
    const rangeSummary = !tempRange.start
      ? t("preset_all_dates")
      : !tempRange.end
        ? t("date_range_picking", { date: formatRangeDate(tempRange.start) })
        : `${formatRangeDate(tempRange.start)} – ${formatRangeDate(tempRange.end)}`;

    const pickSingleAndClose = (date: Date) => {
      onPickSingle?.(startOfDay(date));
      dismiss();
    };

    return (
      <BottomSheet
        ref={ref}
        snapPoints={mode === "range" ? ["72%"] : mode === "month" ? ["60%"] : ["55%"]}
        enableDynamicSizing
        stackBehavior="push"
        onDismiss={onDismiss}
      >
        <View className="gap-3 pb-2">
          {mode === "single" && (
            <View className="flex-row flex-wrap gap-2">
              {presetChip(t("preset_today"), () => pickSingleAndClose(today))}
              {presetChip(t("yesterday"), () => pickSingleAndClose(yesterday))}
            </View>
          )}
          {mode === "month" && (
            <View className="flex-row items-center justify-between">
              <Text className="text-[17px] font-semibold text-foreground">
                {t("jump_to_month")}
              </Text>
              {presetChip(
                t("preset_this_month"),
                () => {
                  onPickMonth?.(firstOfMonth(today));
                  dismiss();
                },
                sameDay(viewingMonth, today),
              )}
            </View>
          )}
          {mode === "range" && (
            <>
              <View className="flex-row items-center gap-1.5">
                <Pressable
                  onPress={() => dismiss()}
                  accessibilityRole="button"
                  accessibilityLabel="Back to filter"
                  className="-ml-2 h-10 w-10 items-center justify-center rounded-full active:bg-muted"
                >
                  <Ionicons name="chevron-back" size={22} color={foregroundColor} />
                </Pressable>
                <Text className="text-[17px] font-semibold text-foreground">{t("date_range")}</Text>
              </View>

              <View className="flex-row gap-2">
                {presetChip(
                  t("preset_this_month"),
                  () => setTempRange(thisMonthRange),
                  sameRange(tempRange, thisMonthRange),
                )}
                {presetChip(
                  t("preset_last_month"),
                  () => setTempRange(lastMonthRange),
                  sameRange(tempRange, lastMonthRange),
                )}
                {presetChip(
                  t("preset_last_7_days"),
                  () => setTempRange(last7Range),
                  sameRange(tempRange, last7Range),
                )}
              </View>

              <Text
                variant="small"
                className="min-h-5 text-center text-muted-foreground"
                accessibilityLiveRegion="polite"
              >
                {rangeSummary}
              </Text>
            </>
          )}

          <CalendarGrid
            locale={locale}
            viewingMonth={viewingMonth}
            onViewingMonthChange={setViewingMonth}
            initialMode={mode === "month" ? "months" : "days"}
            selected={mode === "single" ? tempDate : null}
            rangeStart={mode === "range" ? tempRange.start : null}
            rangeEnd={mode === "range" ? tempRange.end : null}
            onDayPress={(date) => {
              if (mode === "range") {
                const day = startOfDay(date);
                setTempRange((prev) => {
                  if (!prev.start || (prev.start && prev.end)) return { start: day, end: null };
                  if (day.getTime() < prev.start.getTime()) return { start: day, end: null };
                  return { start: prev.start, end: day };
                });
              } else {
                pickSingleAndClose(date);
              }
            }}
            onMonthSelect={
              mode === "month"
                ? (date) => {
                    onPickMonth?.(firstOfMonth(date));
                    dismiss();
                  }
                : undefined
            }
            min={min}
            max={max}
          />

          {mode === "range" && (
            <View className="flex-row gap-3 pt-1">
              <Button
                variant="outline"
                className="flex-1 min-h-12"
                onPress={() => {
                  onResetRange?.();
                  dismiss();
                }}
              >
                {t("preset_all_dates")}
              </Button>
              <Button
                className="flex-1 min-h-12"
                disabled={!tempRange.start || !tempRange.end}
                onPress={() => {
                  if (tempRange.start && tempRange.end) {
                    onApplyRange?.({
                      start: startOfDay(tempRange.start),
                      end: endOfDay(tempRange.end),
                    });
                  }
                  dismiss();
                }}
              >
                {t("apply")}
              </Button>
            </View>
          )}
        </View>
      </BottomSheet>
    );
  },
);

DateFieldSheet.displayName = "DateFieldSheet";
