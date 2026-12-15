import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { Pressable, View } from "react-native";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

export interface SegmentOption<T extends string> {
  label: string;
  value: T;
  icon?: IoniconsIconName;
  activeClassName?: string;
  activeTextClassName?: string;
}

export interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel?: string;
}

export const SegmentedControl = <T extends string>({
  options,
  value,
  onChange,
}: SegmentedControlProps<T>) => {
  return (
    <View className="flex-row p-1 bg-muted/50 rounded-xl">
      {options.map((option) => {
        const isActive = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => {
              if (isActive) return;
              Haptics.selectionAsync();
              onChange(option.value);
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected: isActive }}
            accessibilityLabel={option.label}
            className={cn(
              "flex-1 min-h-11 flex-row items-center justify-center gap-1.5 px-3 rounded-lg border border-transparent",
              isActive ? (option.activeClassName ?? "bg-card border-border") : "bg-transparent",
            )}
          >
            <Text
              className={cn(
                "text-sm",
                isActive
                  ? cn("font-semibold text-foreground", option.activeTextClassName)
                  : "font-medium text-muted-foreground",
              )}
            >
              {option.icon ? <Ionicons name={option.icon} size={16} color="currentColor" /> : null}
              {option.icon ? " " : ""}
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
};
