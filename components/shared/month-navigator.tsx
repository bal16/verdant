import Ionicons from "@react-native-vector-icons/ionicons";
import { View } from "react-native";
import { useThemeColor } from "@/lib/colors";
import { Button } from "@/components/ui/button";
import { DateField } from "@/components/shared/date-field";
import { useSettingsStore } from "@/store/useSettingsStore";

export interface MonthNavigatorProps {
  value: Date;
  onChange: (date: Date) => void;
  formatDate?: (date: Date) => string;
}

// The middle field is flex-1 with min-w-0 so a long month name truncates
// instead of pushing the chevrons or the filter button off-screen.
export const MonthNavigator = ({ value, onChange, formatDate }: MonthNavigatorProps) => {
  const foregroundColor = useThemeColor("--foreground");
  const language = useSettingsStore((s) => s.language);
  const locale = language === "id" ? "id-ID" : "en-US";
  const monthFormat =
    formatDate ??
    ((date: Date) => date.toLocaleDateString(locale, { month: "short", year: "numeric" }));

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
      <DateField
        mode="month"
        value={value}
        onChange={onChange}
        formatDate={monthFormat}
        showIcon={false}
        triggerClassName="border-0 bg-transparent justify-center min-h-11 px-2"
        className="flex-1 min-w-0"
      />
      <Button
        variant="ghost"
        size="icon"
        className="h-11 w-11 shrink-0"
        accessibilityLabel="Next month"
        onPress={() => shiftMonth(1)}
        icon={<Ionicons name="chevron-forward" size={24} color={foregroundColor} />}
      />
    </View>
  );
};
