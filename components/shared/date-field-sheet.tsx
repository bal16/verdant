import { BottomSheetModal, useBottomSheetModal } from "@gorhom/bottom-sheet";
import { forwardRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import { DateRangeValue } from "@/components/shared/date-field";
import { CalendarGrid } from "@/components/shared/calendar-grid";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";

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
  min?: Date;
  max?: Date;
}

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
      min,
      max,
    },
    ref,
  ) => {
    const { t } = useTranslation();
    const { dismiss } = useBottomSheetModal();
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

    const presetChip = (label: string, onPress: () => void) => (
      <Pressable
        key={label}
        onPress={onPress}
        accessibilityRole="button"
        className="min-h-11 px-3 items-center justify-center rounded-full border border-border bg-card active:bg-muted"
      >
        <Text variant="small" className="font-medium">
          {label}
        </Text>
      </Pressable>
    );

    const pickSingleAndClose = (date: Date) => {
      onPickSingle?.(startOfDay(date));
      dismiss();
    };

    return (
      <BottomSheet
        ref={ref}
        snapPoints={mode === "range" ? ["72%"] : ["55%"]}
        enableDynamicSizing={false}
      >
        <View className="gap-3 pb-2">
          {mode === "single" && (
            <View className="flex-row flex-wrap gap-2">
              {presetChip(t("preset_today"), () => pickSingleAndClose(today))}
              {presetChip(t("yesterday"), () => pickSingleAndClose(yesterday))}
            </View>
          )}
          {mode === "month" && (
            <View className="flex-row flex-wrap gap-2">
              {presetChip(t("preset_this_month"), () => {
                onPickMonth?.(firstOfMonth(today));
                dismiss();
              })}
            </View>
          )}
          {mode === "range" && (
            <View className="flex-row flex-wrap gap-2">
              {presetChip(t("preset_this_month"), () => setTempRange(thisMonthRange))}
              {presetChip(t("preset_last_month"), () => setTempRange(lastMonthRange))}
              {presetChip(t("preset_last_7_days"), () => setTempRange(last7Range))}
            </View>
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
