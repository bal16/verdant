import { View } from "react-native";
import { useThemeColor } from "@/lib/colors";

export interface PinDotsInputProps {
  filledCount: number;
  total?: number;
}

export const PinDotsInput = ({ filledCount, total = 4 }: PinDotsInputProps) => {
  const primaryColor = useThemeColor("--primary");

  return (
    <View className="flex-row items-center justify-center gap-4 py-2">
      {Array.from({ length: total }, (_, index) => (
        <View
          key={index}
          accessibilityLabel={index < filledCount ? "filled" : "empty"}
          className={
            index < filledCount
              ? "h-4 w-4 rounded-full"
              : "h-4 w-4 rounded-full border border-border bg-muted"
          }
          style={index < filledCount ? { backgroundColor: primaryColor } : undefined}
        />
      ))}
    </View>
  );
};
