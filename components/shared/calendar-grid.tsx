import Ionicons from "@react-native-vector-icons/ionicons";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useThemeColor } from "@/lib/colors";
import { cn } from "@/lib/utils";
import { Text } from "@/components/ui/text";

export interface DayTotal {
  label: string;
  tone: "income" | "expense" | "neutral";
}

export interface CalendarGridProps {
  locale: string;
  viewingMonth: Date;
  onViewingMonthChange: (date: Date) => void;
  selected?: Date | null;
  rangeStart?: Date | null;
  rangeEnd?: Date | null;
  onDayPress: (date: Date) => void;
  onMonthSelect?: (date: Date) => void;
  initialMode?: GridMode;
  dayTotals?: Map<string, DayTotal>;
  min?: Date;
  max?: Date;
}

export const formatDateKey = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

type GridMode = "days" | "months" | "years";

// Custom grid because the AniUI Calendar ships 36dp day cells and hardcoded
// English weekday and month labels. Cells here stay at least 44dp and all
// labels follow the active locale.
export const CalendarGrid = ({
  locale,
  viewingMonth,
  onViewingMonthChange,
  selected,
  rangeStart,
  rangeEnd,
  onDayPress,
  onMonthSelect,
  initialMode = "days",
  dayTotals,
  min,
  max,
}: CalendarGridProps) => {
  const [mode, setMode] = useState<GridMode>(initialMode);
  const foregroundColor = useThemeColor("--foreground");

  const year = viewingMonth.getFullYear();
  const month = viewingMonth.getMonth();
  const decadeStart = Math.floor(year / 12) * 12;
  const todayDate = new Date();
  const isCurrentMonthYear = year === todayDate.getFullYear() && month === todayDate.getMonth();

  const weekdayLabels = Array.from({ length: 7 }, (_, index) =>
    new Intl.DateTimeFormat(locale, { weekday: "short" }).format(new Date(2023, 0, 1 + index)),
  );
  const monthLabel = new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
  }).format(viewingMonth);
  const monthNames = Array.from({ length: 12 }, (_, index) =>
    new Intl.DateTimeFormat(locale, { month: "short" }).format(new Date(year, index, 1)),
  );

  const shift = (direction: 1 | -1) => {
    if (mode === "days") {
      onViewingMonthChange(new Date(year, month + direction, 1));
    } else if (mode === "months") {
      onViewingMonthChange(new Date(year + direction, month, 1));
    } else {
      onViewingMonthChange(new Date(year + direction * 12, month, 1));
    }
  };

  const headerTitle =
    mode === "days"
      ? monthLabel
      : mode === "months"
        ? `${year}`
        : `${decadeStart} – ${decadeStart + 11}`;

  return (
    <View>
      <View className="flex-row items-center justify-between mb-3">
        <Pressable
          onPress={() => shift(-1)}
          accessibilityRole="button"
          accessibilityLabel="Previous"
          className={cn(
            "h-11 w-11 items-center justify-center rounded-md",
            mode === "months" && "h-10 w-10 rounded-full border border-border",
          )}
        >
          <Ionicons name="chevron-back" size={20} color={foregroundColor} />
        </Pressable>
        <Pressable
          onPress={() => {
            if (mode === "days") setMode("months");
            else if (mode === "months") setMode("years");
          }}
          accessibilityRole="button"
          accessibilityLabel={headerTitle}
          className="min-h-11 items-center justify-center px-2"
        >
          <Text className="text-base font-semibold text-foreground">{headerTitle}</Text>
        </Pressable>
        <Pressable
          onPress={() => shift(1)}
          accessibilityRole="button"
          accessibilityLabel="Next"
          className={cn(
            "h-11 w-11 items-center justify-center rounded-md",
            mode === "months" && "h-10 w-10 rounded-full border border-border",
          )}
        >
          <Ionicons name="chevron-forward" size={20} color={foregroundColor} />
        </Pressable>
      </View>

      {mode === "years" && (
        <View className="flex-row flex-wrap">
          {Array.from({ length: 12 }, (_, i) => decadeStart + i).map((y) => (
            <View key={y} className="w-1/3 items-center p-1">
              <Pressable
                onPress={() => {
                  onViewingMonthChange(new Date(y, month, 1));
                  setMode("months");
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: y === year }}
                className={cn(
                  "min-h-11 w-full items-center justify-center rounded-lg",
                  y === year && "bg-primary",
                )}
              >
                <Text
                  className={cn(
                    "text-sm",
                    y === year ? "text-primary-foreground font-semibold" : "text-foreground",
                  )}
                >
                  {y}
                </Text>
              </Pressable>
            </View>
          ))}
        </View>
      )}

      {mode === "months" && (
        <View className="flex-row flex-wrap gap-y-1.5">
          {monthNames.map((name, index) => {
            const isSelected = index === month;
            const isCurrent = isCurrentMonthYear && index === todayDate.getMonth();
            return (
              <View key={name} className="w-1/3 px-1.5">
                <Pressable
                  onPress={() => {
                    const picked = new Date(year, index, 1);
                    onViewingMonthChange(picked);
                    setMode("days");
                    onMonthSelect?.(picked);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: isSelected }}
                  accessibilityLabel={name}
                  className={cn(
                    "h-11 w-full items-center justify-center rounded-full border border-border bg-card active:bg-muted",
                    isSelected && "border-primary bg-primary",
                  )}
                >
                  <Text
                    className={cn(
                      "text-sm",
                      isSelected ? "text-primary-foreground font-semibold" : "text-foreground",
                    )}
                  >
                    {name}
                  </Text>
                  {isCurrent ? (
                    <View
                      className={cn(
                        "mt-0.5 h-[5px] w-[5px] rounded-full",
                        isSelected ? "bg-primary-foreground" : "bg-primary",
                      )}
                    />
                  ) : null}
                </Pressable>
              </View>
            );
          })}
        </View>
      )}

      {mode === "days" && (
        <>
          <View className="flex-row mb-1">
            {weekdayLabels.map((label, index) => (
              <View key={`${label}-${index}`} className="flex-1 items-center py-1">
                <Text className="text-xs font-medium text-muted-foreground">{label}</Text>
              </View>
            ))}
          </View>
          <View className="flex-row flex-wrap">
            {(() => {
              const firstDay = new Date(year, month, 1).getDay();
              const daysInMonth = new Date(year, month + 1, 0).getDate();
              const cells: (number | null)[] = [
                ...Array(firstDay).fill(null),
                ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
              ];
              return cells.map((day, i) => {
                if (day === null) return <View key={`e-${i}`} className="w-[14.28%] h-[52px]" />;
                const date = new Date(year, month, day);
                const sel = selected ? sameDay(date, selected) : false;
                const rs = rangeStart ? sameDay(date, rangeStart) : false;
                const re = rangeEnd ? sameDay(date, rangeEnd) : false;
                const inDraftRange =
                  rangeStart &&
                  date.getTime() >= rangeStart.getTime() &&
                  date.getTime() <= (rangeEnd?.getTime() ?? rangeStart.getTime());
                const today = sameDay(date, new Date());
                const off = (min && date < min) || (max && date > max);
                const total = dayTotals?.get(formatDateKey(date));
                const fullLabel = new Intl.DateTimeFormat(locale, {
                  dateStyle: "full",
                }).format(date);
                return (
                  <View key={day} className="w-[14.28%] items-center justify-center">
                    <Pressable
                      onPress={() => onDayPress(date)}
                      disabled={!!off}
                      accessibilityRole="button"
                      accessibilityState={{ selected: !!(sel || rs || re), disabled: !!off }}
                      accessibilityLabel={total ? `${fullLabel}, ${total.label}` : fullLabel}
                      className={cn(
                        "h-[52px] w-full items-center justify-center rounded-xl",
                        inDraftRange && !sel && !rs && !re && "bg-primary/15",
                        (sel || rs || re) && "bg-primary",
                        today && inDraftRange && !sel && !rs && !re && "bg-primary",
                        today && !inDraftRange && !sel && !rs && !re && "border border-primary",
                        off && "opacity-30",
                      )}
                    >
                      <Text
                        className={cn(
                          "text-sm leading-4",
                          sel || rs || re || (today && inDraftRange)
                            ? "text-primary-foreground font-semibold"
                            : "text-foreground",
                        )}
                      >
                        {day}
                      </Text>
                      {total ? (
                        <Text
                          className={cn(
                            "text-[10px] leading-3 font-semibold",
                            sel || rs || re || (today && inDraftRange)
                              ? "text-primary-foreground"
                              : total.tone === "income"
                                ? "text-income"
                                : total.tone === "expense"
                                  ? "text-expense"
                                  : "text-muted-foreground",
                          )}
                          style={{ fontVariant: ["tabular-nums"] }}
                          numberOfLines={1}
                        >
                          {total.label}
                        </Text>
                      ) : null}
                    </Pressable>
                  </View>
                );
              });
            })()}
          </View>
        </>
      )}
    </View>
  );
};
