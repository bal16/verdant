import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Text } from "@/components/ui/text";
import { useThemeColor } from "@/lib/colors";
import { cn } from "@/lib/utils";

export interface ListRowProps {
  icon: IoniconsIconName;
  iconColor?: string;
  title: string;
  subtitle?: string;
  amountLabel?: string;
  amountClassName?: string;
  trailing?: ReactNode;
  onPress?: () => void;
  accessibilityLabel: string;
  isLast?: boolean;
}

// Flat list row: hairline separators instead of a bordered card per row, so
// scanning a list stays calm and only hero surfaces carry card weight.
export const ListRow = ({
  icon,
  iconColor,
  title,
  subtitle,
  amountLabel,
  amountClassName,
  trailing,
  onPress,
  accessibilityLabel,
  isLast = false,
}: ListRowProps) => {
  const foregroundColor = useThemeColor("--foreground");

  const content = (
    <View
      className={cn("flex-row items-center gap-3 px-4 py-3.5", !isLast && "border-b border-border")}
    >
      <Ionicons name={icon} size={24} color={iconColor ?? foregroundColor} />
      <View className="flex-1 min-w-0">
        <Text variant="p" className="text-base font-semibold" numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="small" className="text-muted-foreground" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing ??
        (amountLabel ? (
          <Text
            variant="p"
            className={cn("text-lg font-semibold", amountClassName)}
            style={{ fontVariant: ["tabular-nums"] }}
            numberOfLines={1}
          >
            {amountLabel}
          </Text>
        ) : null)}
    </View>
  );

  if (!onPress) {
    return content;
  }

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      className="active:bg-muted"
    >
      {content}
    </Pressable>
  );
};
