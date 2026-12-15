import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import { View } from "react-native";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { useThemeColor } from "@/lib/colors";

export interface EmptyStateProps {
  icon: IoniconsIconName;
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const EmptyState = ({ icon, title, subtitle, actionLabel, onAction }: EmptyStateProps) => {
  const mutedColor = useThemeColor("--muted-foreground");

  return (
    <View className="mt-10 items-center gap-3 px-4">
      <Ionicons name={icon} size={40} color={mutedColor} />
      <Text className="text-center text-muted-foreground">{title}</Text>
      {subtitle ? (
        <Text variant="small" className="text-center text-muted-foreground">
          {subtitle}
        </Text>
      ) : null}
      {actionLabel && onAction ? (
        <Button variant="outline" onPress={onAction}>
          {actionLabel}
        </Button>
      ) : null}
    </View>
  );
};
