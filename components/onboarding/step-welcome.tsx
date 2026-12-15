import Ionicons from "@react-native-vector-icons/ionicons";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { Text } from "@/components/ui/text";
import { useThemeColor } from "@/lib/colors";
import { getSymbol } from "@/lib/currency-utils";
import type { Currency, Language } from "@/store/useSettingsStore";

const LANGUAGES: { code: Language; label: string; nativeLabel: string }[] = [
  { code: "id", label: "Indonesia", nativeLabel: "Bahasa Indonesia" },
  { code: "en", label: "English", nativeLabel: "English" },
];

const CURRENCIES: { code: Currency; name: string }[] = [
  { code: "IDR", name: "Rupiah" },
  { code: "USD", name: "US Dollar" },
  { code: "EUR", name: "Euro" },
];

export interface StepWelcomeProps {
  language: Language;
  displayCurrency: Currency;
  loadingCurrency: Currency | null;
  onSelectLanguage: (lang: Language) => void;
  onSelectCurrency: (currency: Currency) => void;
}

export const StepWelcome = ({
  language,
  displayCurrency,
  loadingCurrency,
  onSelectLanguage,
  onSelectCurrency,
}: StepWelcomeProps) => {
  const { t } = useTranslation();
  const primaryColor = useThemeColor("--primary");
  const mutedColor = useThemeColor("--muted-foreground");

  return (
    <ScrollView
      className="flex-1"
      contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24 }}
      showsVerticalScrollIndicator={false}
    >
      {/* Brand Emblem & Welcome Copy */}
      <View className="items-center mb-8">
        <View className="w-16 h-16 rounded-2xl bg-primary/15 border border-primary/30 items-center justify-center mb-4">
          <Ionicons name="wallet-outline" size={32} color={primaryColor} />
        </View>
        <Text variant="h2" className="text-center font-bold mb-2">
          {t("onboarding_welcome_title")}
        </Text>
        <Text variant="muted" className="text-center leading-6 px-2">
          {t("onboarding_welcome_subtitle")}
        </Text>
      </View>

      {/* Language Selector */}
      <View className="mb-6">
        <Text variant="small" className="font-semibold text-muted-foreground mb-3">
          {t("onboarding_select_language")}
        </Text>
        <View className="flex-row gap-3">
          {LANGUAGES.map((item) => {
            const selected = language === item.code;
            return (
              <Pressable
                key={item.code}
                onPress={() => onSelectLanguage(item.code)}
                accessibilityRole="button"
                className={`flex-1 p-4 rounded-2xl border active:scale-[0.98] ${
                  selected ? "bg-primary/15 border-primary" : "bg-card border-border"
                }`}
              >
                <View className="flex-row items-center justify-between mb-1">
                  <Text
                    variant="p"
                    className={`font-semibold ${selected ? "text-primary" : "text-foreground"}`}
                  >
                    {item.label}
                  </Text>
                  {selected ? (
                    <Ionicons name="checkmark-circle" size={20} color={primaryColor} />
                  ) : null}
                </View>
                <Text variant="small" className="text-xs text-muted-foreground">
                  {item.nativeLabel}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Currency Selector */}
      <View>
        <Text variant="small" className="font-semibold text-muted-foreground mb-3">
          {t("onboarding_select_currency")}
        </Text>
        <View className="flex-row gap-3">
          {CURRENCIES.map((item) => {
            const selected = displayCurrency === item.code;
            const isLoading = loadingCurrency === item.code;
            const isDisabled = loadingCurrency !== null;
            return (
              <Pressable
                key={item.code}
                disabled={isDisabled}
                onPress={() => onSelectCurrency(item.code)}
                accessibilityRole="button"
                className={`flex-1 items-center py-4 px-2 rounded-2xl border active:scale-[0.98] ${
                  selected ? "bg-primary/15 border-primary" : "bg-card border-border"
                } ${isDisabled && !isLoading ? "opacity-50" : ""}`}
              >
                <View className="h-7 items-center justify-center mb-1">
                  {isLoading ? (
                    <ActivityIndicator size="small" color={primaryColor} />
                  ) : (
                    <Text
                      variant="h4"
                      className={`font-bold ${selected ? "text-primary" : "text-foreground"}`}
                    >
                      {getSymbol(item.code)}
                    </Text>
                  )}
                </View>
                <Text
                  variant="small"
                  className={`font-semibold ${selected ? "text-primary" : "text-foreground"}`}
                >
                  {item.code}
                </Text>
                <Text variant="small" className="text-xs text-muted-foreground mt-0.5">
                  {item.name}
                </Text>
                <View className="h-5 mt-1 items-center justify-center">
                  {selected && !isLoading ? (
                    <Ionicons name="checkmark-circle" size={18} color={primaryColor} />
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>

        {/* Offline Currency Hint */}
        <View className="flex-row items-start gap-2.5 mt-4 p-3.5 rounded-xl bg-muted/40 border border-border">
          <Ionicons
            name="information-circle-outline"
            size={18}
            color={mutedColor}
            style={{ marginTop: 1 }}
          />
          <Text variant="small" className="flex-1 text-xs text-muted-foreground leading-5">
            {t("onboarding_currency_hint")}
          </Text>
        </View>
      </View>
    </ScrollView>
  );
};
