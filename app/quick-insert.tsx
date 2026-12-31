import Ionicons from "@react-native-vector-icons/ionicons";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { QuickInsertSection } from "@/components/settings/quick-insert-section";
import { Text } from "@/components/ui/text";
import { useThemeColor } from "@/lib/colors";

export default function QuickInsertScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const foregroundColor = useThemeColor("--foreground");

  return (
    <View className="flex-1 bg-background pt-2">
      <View className="flex-row items-center gap-3 px-4 py-3 border-b border-border">
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          className="p-2.5 -ml-2.5 rounded-full active:bg-muted"
        >
          <Ionicons name="arrow-back" size={24} color={foregroundColor} />
        </Pressable>
        <Text variant="h3" className="font-bold">
          {t("quick_insert_section")}
        </Text>
      </View>

      <ScrollView
        className="flex-1 pt-4"
        contentContainerStyle={{ paddingBottom: 24 + insets.bottom }}
        showsVerticalScrollIndicator={false}
      >
        <QuickInsertSection />
      </ScrollView>
    </View>
  );
}
