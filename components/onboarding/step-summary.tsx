import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import { useTranslation } from "react-i18next";
import { ScrollView, View } from "react-native";
import { Text } from "@/components/ui/text";
import { useThemeColor } from "@/lib/colors";
import { getSymbol } from "@/lib/currency-utils";
import type { Currency, Language } from "@/store/useSettingsStore";

export interface StepSummaryProps {
  language: Language;
  displayCurrency: Currency;
  walletCount: number;
  categoryCount: number;
  includeDemo: boolean;
}

interface SummaryRowItem {
  icon: IoniconsIconName;
  label: string;
  value: string;
  tabular?: boolean;
}

export const StepSummary = ({
  language,
  displayCurrency,
  walletCount,
  categoryCount,
  includeDemo,
}: StepSummaryProps) => {
  const { t } = useTranslation();
  const primaryColor = useThemeColor("--primary");

  const rows: SummaryRowItem[] = [
    {
      icon: "globe-outline",
      label: t("onboarding_summary_language"),
      value: language === "id" ? "Indonesia" : "English",
    },
    {
      icon: "cash-outline",
      label: t("onboarding_summary_currency"),
      value: `${displayCurrency} (${getSymbol(displayCurrency)})`,
    },
    {
      icon: "wallet-outline",
      label: t("onboarding_summary_wallets"),
      value: String(walletCount),
      tabular: true,
    },
    {
      icon: "layers-outline",
      label: t("onboarding_summary_categories"),
      value: String(categoryCount),
      tabular: true,
    },
    {
      icon: "sparkles-outline",
      label: t("onboarding_summary_demo"),
      value: includeDemo ? t("onboarding_summary_yes") : t("onboarding_summary_no"),
    },
  ];

  return (
    <ScrollView
      className="flex-1"
      contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24 }}
      showsVerticalScrollIndicator={false}
    >
      {/* Celebratory Header */}
      <View className="items-center mb-8">
        <View className="w-20 h-20 rounded-full bg-primary/15 border border-primary/30 items-center justify-center mb-4">
          <Ionicons name="checkmark-circle" size={44} color={primaryColor} />
        </View>
        <Text variant="h2" className="text-center font-bold mb-1.5">
          {t("onboarding_summary_title")}
        </Text>
        <Text variant="muted" className="text-center leading-6 px-4">
          {t("onboarding_summary_subtitle")}
        </Text>
      </View>

      {/* Summary Card */}
      <View className="rounded-2xl border border-border bg-card overflow-hidden">
        {rows.map((row, idx) => (
          <View
            key={row.label}
            className={`flex-row items-center justify-between px-4 py-4 ${
              idx < rows.length - 1 ? "border-b border-border" : ""
            }`}
          >
            <View className="flex-row items-center gap-3 mr-4">
              <View className="w-9 h-9 rounded-xl bg-primary/10 items-center justify-center">
                <Ionicons name={row.icon} size={18} color={primaryColor} />
              </View>
              <Text variant="small" className="text-muted-foreground font-medium">
                {row.label}
              </Text>
            </View>
            <Text
              variant="small"
              className="font-semibold text-foreground text-right flex-shrink"
              style={row.tabular ? { fontVariant: ["tabular-nums"] } : undefined}
            >
              {row.value}
            </Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
};
