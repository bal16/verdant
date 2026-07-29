import { View } from "react-native";
import { Separator } from "../ui/separator";
import { Switch } from "../ui/switch";
import { Text } from "../ui/text";
import { useTheme } from "../ui/theme-provider";
import { Select } from "../ui/select";
import { useSettingsStore } from "@/store/useSettingsStore";
import { useTranslation } from "react-i18next";
import { fetchExchangeRate } from "@/lib/currency-utils";
import { useState } from "react";

const DarkModeToggle = () => {
  const { resolvedTheme, toggleTheme } = useTheme();
  const { t } = useTranslation();

  return (
    <View className="flex-row items-center justify-between px-4 py-3">
      <View className="flex-1">
        <Text variant="p" className="font-medium">
          {t('theme')}
        </Text>
        <Text variant="small" className="text-muted-foreground mt-0.5">
          {t('appearance')}
        </Text>
      </View>
      <Switch
        value={resolvedTheme === "dark"}
        onValueChange={toggleTheme}
        accessibilityRole="switch"
      />
    </View>
  );
};

export const PreferencesSection = () => {
  const { language, setLanguage, displayCurrency, setDisplayCurrency, setExchangeRate } = useSettingsStore();
  const { t } = useTranslation();
  const [loadingCurrency, setLoadingCurrency] = useState(false);

  const handleCurrencyChange = async (val: string) => {
    const curr = val as 'IDR' | 'USD' | 'EUR';
    setLoadingCurrency(true);
    const rate = await fetchExchangeRate(curr);
    setExchangeRate(rate);
    setDisplayCurrency(curr);
    setLoadingCurrency(false);
  };

  return (
    <View className="mx-4 mb-6 overflow-hidden border rounded-2xl border-border bg-card">
      <DarkModeToggle />
      <Separator />
      
      <View className="flex-row items-center justify-between px-4 py-2">
        <Text variant="p" className="flex-1 font-medium">
          {t('language')}
        </Text>
        <View className="w-32">
          <Select 
            value={language}
            onValueChange={(val) => setLanguage(val as 'en' | 'id')}
            options={[
              { label: "English", value: "en" },
              { label: "Indonesia", value: "id" }
            ]}
            className="border-0 bg-transparent h-10 px-0"
          />
        </View>
      </View>

      <Separator />

      <View className="flex-row items-center justify-between px-4 py-2">
        <Text variant="p" className="flex-1 font-medium">
          {t('currency')}
          {loadingCurrency && <Text variant="small" className="text-muted-foreground ml-2"> (Updating...)</Text>}
        </Text>
        <View className="w-32">
          <Select 
            value={displayCurrency}
            onValueChange={handleCurrencyChange}
            options={[
              { label: "IDR", value: "IDR" },
              { label: "USD", value: "USD" },
              { label: "EUR", value: "EUR" }
            ]}
            className="border-0 bg-transparent h-10 px-0"
          />
        </View>
      </View>
    </View>
  );
};
