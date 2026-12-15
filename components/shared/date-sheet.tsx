import { BottomSheetModal, useBottomSheetModal } from "@gorhom/bottom-sheet";
import Ionicons from "@react-native-vector-icons/ionicons";
import { useRef } from "react";
import { Pressable, View } from "react-native";
import { useBottomSheetBackHandler } from "@/hooks/useBottomSheetBackHandler";
import { useThemeColor } from "@/lib/colors";
import { cn } from "@/lib/utils";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Calendar } from "@/components/ui/calendar";
import { Text } from "@/components/ui/text";

export interface DateSheetProps {
  value?: Date;
  onChange?: (date: Date) => void;
  formatDate?: (date: Date) => string;
  className?: string;
  accessibilityLabel?: string;
}

export const DateSheet = ({
  value,
  onChange,
  formatDate,
  className,
  accessibilityLabel,
}: DateSheetProps) => {
  const sheetRef = useRef<BottomSheetModal>(null);
  const mutedColor = useThemeColor("--muted-foreground");
  useBottomSheetBackHandler(sheetRef);

  const label = value
    ? (formatDate ?? ((d: Date) => d.toLocaleDateString()))(value)
    : (accessibilityLabel ?? "");

  return (
    <View className={cn("flex-1", className)}>
      <Pressable
        onPress={() => sheetRef.current?.present()}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        className="flex-row items-center justify-between min-h-11 px-3 rounded-lg border border-input bg-background active:opacity-70"
      >
        <Text variant="p" className="text-sm font-medium" numberOfLines={1}>
          {label}
        </Text>
        <Ionicons name="calendar-outline" size={16} color={mutedColor} />
      </Pressable>
      <DateSheetContent sheetRef={sheetRef} value={value} onChange={onChange} />
    </View>
  );
};

interface DateSheetContentProps {
  sheetRef: React.RefObject<BottomSheetModal | null>;
  value?: Date;
  onChange?: (date: Date) => void;
}

const DateSheetContent = ({ sheetRef, value, onChange }: DateSheetContentProps) => {
  const { dismiss } = useBottomSheetModal();

  return (
    <BottomSheet ref={sheetRef} snapPoints={["60%"]} enableDynamicSizing={false}>
      <Calendar
        selected={value}
        onSelect={(date) => {
          onChange?.(date);
          dismiss();
        }}
      />
    </BottomSheet>
  );
};
