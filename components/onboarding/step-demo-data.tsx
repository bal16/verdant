import Ionicons from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, View } from "react-native";
import { Switch } from "@/components/ui/switch";
import { Text } from "@/components/ui/text";
import { useThemeColor } from "@/lib/colors";

export interface StepDemoDataProps {
  includeDemo: boolean;
  hasNonZeroBalance: boolean;
  onToggleDemo: (value: boolean) => void;
}

export const StepDemoData = ({
  includeDemo,
  hasNonZeroBalance,
  onToggleDemo,
}: StepDemoDataProps) => {
  const { t } = useTranslation();
  const primaryColor = useThemeColor("--primary");
  const mutedColor = useThemeColor("--muted-foreground");

  const handleToggle = (next: boolean) => {
    Haptics.selectionAsync();
    onToggleDemo(next);
  };

  return (
    <ScrollView
      className="flex-1"
      contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24 }}
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <View className="mb-6">
        <View className="w-14 h-14 rounded-2xl bg-primary/15 border border-primary/30 items-center justify-center mb-4">
          <Ionicons name="pie-chart-outline" size={28} color={primaryColor} />
        </View>
        <Text variant="h2" className="font-bold mb-1.5">
          {t("onboarding_demo_title")}
        </Text>
        <Text variant="muted" className="leading-6">
          {t("onboarding_demo_subtitle")}
        </Text>
      </View>

      {/* Toggle Card */}
      <Pressable
        onPress={() => handleToggle(!includeDemo)}
        accessibilityRole="switch"
        accessibilityState={{ checked: includeDemo }}
        className={`flex-row items-center justify-between p-4 rounded-2xl border mb-4 ${
          includeDemo ? "bg-primary/10 border-primary" : "bg-card border-border"
        }`}
      >
        <View className="flex-row items-center gap-3.5 flex-1 mr-3">
          <View className="w-11 h-11 rounded-xl bg-primary/15 items-center justify-center">
            <Ionicons name="sparkles-outline" size={22} color={primaryColor} />
          </View>
          <View className="flex-1">
            <Text variant="p" className="font-semibold leading-5">
              {t("onboarding_demo_toggle_title")}
            </Text>
            <Text variant="small" className="text-xs text-muted-foreground mt-1 leading-4">
              {t("onboarding_demo_toggle_desc")}
            </Text>
          </View>
        </View>

        <Switch value={includeDemo} onValueChange={handleToggle} />
      </Pressable>

      {/* Balance Safeguard Warning Banner */}
      {includeDemo && hasNonZeroBalance ? (
        <View className="flex-row items-start gap-3 p-4 mb-4 rounded-2xl border border-amber-500/40 bg-amber-500/15">
          <Ionicons name="warning-outline" size={20} color="#F59E0B" style={{ marginTop: 1 }} />
          <Text variant="small" className="flex-1 text-xs leading-5 text-foreground">
            {t("onboarding_demo_balance_warning")}
          </Text>
        </View>
      ) : null}

      {/* Info Note */}
      <View className="flex-row items-start gap-3 p-4 rounded-2xl bg-muted/40 border border-border">
        <Ionicons
          name="information-circle-outline"
          size={18}
          color={mutedColor}
          style={{ marginTop: 1 }}
        />
        <Text variant="small" className="flex-1 text-xs text-muted-foreground leading-5">
          {t("onboarding_demo_note")}
        </Text>
      </View>
    </ScrollView>
  );
};
