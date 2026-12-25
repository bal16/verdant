import { Ionicons } from "@react-native-vector-icons/ionicons";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, View } from "react-native";
import { CloudAccountSection } from "@/components/settings/cloud-account-section";
import { Text } from "@/components/ui/text";
import { useThemeColor } from "@/lib/colors";

export default function CloudAccountScreen() {
  const { t } = useTranslation();
  const foregroundColor = useThemeColor("--foreground");

  return (
    <View className="flex-1 bg-background pt-2">
      <View className="flex-row items-center px-4 py-3 border-b border-border">
        <View className="flex-row items-center gap-3">
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            className="p-2.5 -ml-2.5 rounded-full active:bg-muted"
          >
            <Ionicons name="arrow-back" size={24} color={foregroundColor} />
          </Pressable>
          <Text variant="h3" className="font-bold">
            {t("cloud_title")}
          </Text>
        </View>
      </View>

      <ScrollView className="flex-1 pt-4" contentContainerStyle={{ paddingBottom: 32 }}>
        <CloudAccountSection />
      </ScrollView>
    </View>
  );
}
