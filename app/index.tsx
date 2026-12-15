import Ionicons from "@react-native-vector-icons/ionicons";
import { type Href, Redirect } from "expo-router";
import { useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { Text } from "@/components/ui/text";
import { useThemeColor } from "@/lib/colors";
import { hasExistingWalletsInDb } from "@/services/onboarding.service";
import { useSettingsStore } from "@/store/useSettingsStore";

export default function Index() {
  const { t } = useTranslation();
  const primaryColor = useThemeColor("--primary");
  const hasHydrated = useSettingsStore((s) => s._hasHydrated);
  const hasCompletedOnboarding = useSettingsStore((s) => s.hasCompletedOnboarding);
  const setHasCompletedOnboarding = useSettingsStore((s) => s.setHasCompletedOnboarding);

  const hasExistingData = useMemo(
    () => (hasHydrated && !hasCompletedOnboarding ? hasExistingWalletsInDb() : false),
    [hasHydrated, hasCompletedOnboarding],
  );

  useEffect(() => {
    if (hasExistingData && !hasCompletedOnboarding) {
      setHasCompletedOnboarding(true);
    }
  }, [hasExistingData, hasCompletedOnboarding, setHasCompletedOnboarding]);

  if (!hasHydrated) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-background">
        <Ionicons name="wallet-outline" size={40} color={primaryColor} />
        <Text variant="h4" className="font-bold">
          {t("app_name")}
        </Text>
      </View>
    );
  }

  const target: Href =
    hasCompletedOnboarding || hasExistingData ? "/(tabs)/dashboard" : ("/onboarding" as Href);

  return <Redirect href={target} />;
}
