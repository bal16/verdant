import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Text } from "@/components/ui/text";
import { useThemeColor } from "@/lib/colors";
import { cn } from "@/lib/utils";

export interface SettingRowProps {
  icon: IoniconsIconName;
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  destructive?: boolean;
}

// One control per row: when a row has a Switch trailing, the row itself is
// not pressable. Icon is monochrome without a tinted box.
export const SettingRow = ({
  icon,
  title,
  subtitle,
  trailing,
  onPress,
  accessibilityLabel,
  destructive = false,
}: SettingRowProps) => {
  const foregroundColor = useThemeColor("--foreground");
  const destructiveColor = useThemeColor("--destructive");
  const iconColor = destructive ? destructiveColor : foregroundColor;

  const content = (
    <View className="flex-row items-center justify-between px-4 py-4 min-h-[60px]">
      <View className="flex-row items-center flex-1 min-w-0 mr-3">
        <Ionicons name={icon} size={22} color={iconColor} />
        <View className="flex-1 min-w-0 ml-3">
          <Text
            variant="p"
            className={cn("text-base font-medium", destructive && "text-destructive")}
            numberOfLines={1}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text variant="small" className="text-muted-foreground mt-0.5" numberOfLines={2}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>
      {trailing}
    </View>
  );

  if (!onPress) {
    return content;
  }

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      className={cn("active:bg-muted", destructive && "active:bg-destructive/10")}
    >
      {content}
    </Pressable>
  );
};
