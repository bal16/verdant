import Ionicons from "@react-native-vector-icons/ionicons";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { Text } from "@/components/ui/text";
import { useThemeColor } from "@/lib/colors";

export const UserCard = () => {
  const { t } = useTranslation();
  const foregroundColor = useThemeColor("--foreground");

  return (
    <View className="flex-row items-center px-4 py-4 mx-4 mb-4 overflow-hidden border rounded-2xl border-border bg-card">
      <Ionicons name="person-outline" size={24} color={foregroundColor} />
      <View className="flex-1 ml-3">
        <Text variant="p" className="text-base font-semibold">
          {t("local_profile")}
        </Text>
        <Text variant="small" className="text-muted-foreground">
          {t("profile_subtitle")}
        </Text>
      </View>
    </View>
  );
};
