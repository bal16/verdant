import { BottomSheetModal, useBottomSheetModal } from "@gorhom/bottom-sheet";
import Ionicons from "@react-native-vector-icons/ionicons";
import { useRef } from "react";
import { Pressable, View } from "react-native";
import { useBottomSheetBackHandler } from "@/hooks/useBottomSheetBackHandler";
import { useThemeColor } from "@/lib/colors";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Text } from "@/components/ui/text";

export interface MonthNavigatorProps {
  value: Date;
  onChange: (date: Date) => void;
  formatDate?: (date: Date) => string;
}

// The middle label is flex-1 with min-w-0 so a long month name truncates
// instead of pushing the chevrons or the filter button off-screen.
export const MonthNavigator = ({ value, onChange, formatDate }: MonthNavigatorProps) => {
  const sheetRef = useRef<BottomSheetModal>(null);
  const foregroundColor = useThemeColor("--foreground");
  useBottomSheetBackHandler(sheetRef);

  const label = formatDate
    ? formatDate(value)
    : value.toLocaleString("default", { month: "long", year: "numeric" });

  const shiftMonth = (offset: number) => {
    onChange(new Date(value.getFullYear(), value.getMonth() + offset, 1));
  };

  return (
    <View className="flex-row items-center flex-1 min-w-0 gap-1">
      <Button
        variant="ghost"
        size="icon"
        className="h-11 w-11 shrink-0"
        accessibilityLabel="Previous month"
        onPress={() => shiftMonth(-1)}
        icon={<Ionicons name="chevron-back" size={24} color={foregroundColor} />}
      />
      <Pressable
        onPress={() => sheetRef.current?.present()}
        accessibilityRole="button"
        accessibilityLabel={label}
        className="flex-1 min-w-0 min-h-11 items-center justify-center px-2 active:opacity-60"
      >
        <Text variant="p" className="text-base font-medium" numberOfLines={1}>
          {label}
        </Text>
      </Pressable>
      <Button
        variant="ghost"
        size="icon"
        className="h-11 w-11 shrink-0"
        accessibilityLabel="Next month"
        onPress={() => shiftMonth(1)}
        icon={<Ionicons name="chevron-forward" size={24} color={foregroundColor} />}
      />
      <MonthSheet sheetRef={sheetRef} value={value} onChange={onChange} />
    </View>
  );
};

interface MonthSheetProps {
  sheetRef: React.RefObject<BottomSheetModal | null>;
  value: Date;
  onChange: (date: Date) => void;
}

const MonthSheet = ({ sheetRef, value, onChange }: MonthSheetProps) => {
  const { dismiss } = useBottomSheetModal();

  return (
    <BottomSheet ref={sheetRef} snapPoints={["55%"]} enableDynamicSizing={false}>
      <Calendar
        pickMode="month"
        selected={value}
        onSelect={(date) => {
          onChange(date);
          dismiss();
        }}
      />
    </BottomSheet>
  );
};
