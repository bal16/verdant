import { BottomSheetModal } from "@gorhom/bottom-sheet";
import Ionicons from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, View } from "react-native";
import { useBottomSheetBackHandler } from "@/hooks/useBottomSheetBackHandler";
import { useThemeColor } from "@/lib/colors";
import { fetchExchangeRate } from "@/lib/currency-utils";
import { createLogger } from "@/lib/logger";
import { SettingRow } from "@/components/settings/setting-row";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { type Currency, type ThemeMode, useSettingsStore } from "@/store/useSettingsStore";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import { useTheme } from "@/components/ui/theme-provider";

const logger = createLogger("PreferencesSection");

const ThemePicker = () => {
  const { theme, setTheme } = useTheme();
  const { t } = useTranslation();
  const foregroundColor = useThemeColor("--foreground");

  return (
    <View className="px-4 py-4">
      <View className="flex-row items-center mb-3">
        <Ionicons name="contrast-outline" size={22} color={foregroundColor} />
        <View className="ml-3">
          <Text variant="p" className="text-base font-medium">
            {t("theme")}
          </Text>
          <Text variant="small" className="text-muted-foreground mt-0.5">
            {t("appearance")}
          </Text>
        </View>
      </View>
      <SegmentedControl<ThemeMode>
        value={theme}
        onChange={(value) => setTheme(value)}
        options={[
          { label: t("theme_light"), value: "light", icon: "sunny-outline" },
          { label: t("theme_system"), value: "system", icon: "phone-portrait-outline" },
          { label: t("theme_dark"), value: "dark", icon: "moon-outline" },
        ]}
      />
    </View>
  );
};

export const PreferencesSection = () => {
  const language = useSettingsStore((s) => s.language);
  const setLanguage = useSettingsStore((s) => s.setLanguage);
  const displayCurrency = useSettingsStore((s) => s.displayCurrency);
  const setDisplayCurrency = useSettingsStore((s) => s.setDisplayCurrency);
  const setExchangeRate = useSettingsStore((s) => s.setExchangeRate);
  const lastRateUpdatedAt = useSettingsStore((s) => s.lastRateUpdatedAt);
  const { t } = useTranslation();
  const [loadingCurrency, setLoadingCurrency] = useState<Currency | null>(null);

  const languageSheetRef = useRef<BottomSheetModal>(null);
  const currencySheetRef = useRef<BottomSheetModal>(null);
  useBottomSheetBackHandler(languageSheetRef);
  useBottomSheetBackHandler(currencySheetRef);
  const mutedColor = useThemeColor("--muted-foreground");
  const primaryColor = useThemeColor("--primary");
  const rateLocale = language === "id" ? "id-ID" : "en-US";
  const lastUpdatedLabel = lastRateUpdatedAt
    ? t("last_updated", {
        date: new Date(lastRateUpdatedAt).toLocaleDateString(rateLocale),
      })
    : undefined;

  const handleCurrencyChange = async (val: string) => {
    const curr = val as Currency;
    if (curr === displayCurrency) return;
    currencySheetRef.current?.dismiss();
    setLoadingCurrency(curr);
    try {
      const rate = await fetchExchangeRate(curr);
      setExchangeRate(rate, Date.now());
      setDisplayCurrency(curr);
    } catch (e) {
      const stale = lastRateUpdatedAt ? new Date(lastRateUpdatedAt).toLocaleDateString() : null;
      logger.error(t("currency_update_failed") + (stale ? `, using last rate from ${stale}` : ""), {
        err: e,
        cause: e,
      });
      Alert.alert(t("currency"), t("currency_update_failed") + (stale ? `\n(${stale})` : ""));
    } finally {
      setLoadingCurrency(null);
    }
  };

  const handleLanguageChange = (val: "en" | "id") => {
    setLanguage(val);
    languageSheetRef.current?.dismiss();
  };

  return (
    <>
      <View className="mx-4 mb-6 overflow-hidden border rounded-2xl border-border bg-card">
        <ThemePicker />
        <Separator />

        <SettingRow
          icon="globe-outline"
          title={t("language")}
          onPress={() => {
            Haptics.selectionAsync();
            languageSheetRef.current?.present();
          }}
          trailing={
            <View className="flex-row items-center gap-1">
              <Text className="text-muted-foreground">
                {language === "id" ? "Indonesia" : "English"}
              </Text>
              <Ionicons name="chevron-forward" size={16} color={mutedColor} />
            </View>
          }
        />

        <Separator />

        <SettingRow
          icon="cash-outline"
          title={t("currency")}
          subtitle={loadingCurrency ? t("updating_currency") : lastUpdatedLabel}
          onPress={() => {
            Haptics.selectionAsync();
            currencySheetRef.current?.present();
          }}
          trailing={
            <View className="flex-row items-center gap-1">
              <Text className="text-muted-foreground">{displayCurrency}</Text>
              <Ionicons name="chevron-forward" size={16} color={mutedColor} />
            </View>
          }
        />
      </View>

      <BottomSheet ref={languageSheetRef} snapPoints={["30%"]} enableDynamicSizing={false}>
        <View className="pb-4">
          <Text variant="h3" className="mb-4 text-center">
            {t("language")}
          </Text>
          <Pressable
            className="flex-row justify-between items-center py-4 border-b border-border active:bg-muted px-2"
            onPress={() => handleLanguageChange("en")}
          >
            <Text className="text-lg">English</Text>
            {language === "en" && <Ionicons name="checkmark" size={20} color={primaryColor} />}
          </Pressable>
          <Pressable
            className="flex-row justify-between items-center py-4 active:bg-muted px-2"
            onPress={() => handleLanguageChange("id")}
          >
            <Text className="text-lg">Indonesia</Text>
            {language === "id" && <Ionicons name="checkmark" size={20} color={primaryColor} />}
          </Pressable>
        </View>
      </BottomSheet>

      <BottomSheet ref={currencySheetRef} snapPoints={["35%"]} enableDynamicSizing={false}>
        <View className="pb-4">
          <Text variant="h3" className="mb-4 text-center">
            {t("currency")}
          </Text>
          {["IDR", "USD", "EUR"].map((curr, idx) => (
            <Pressable
              key={curr}
              disabled={loadingCurrency === curr}
              className={`flex-row justify-between items-center py-4 active:bg-muted px-2 ${idx < 2 ? "border-b border-border" : ""} ${loadingCurrency === curr ? "opacity-50" : ""}`}
              onPress={() => handleCurrencyChange(curr)}
            >
              <Text className="text-lg">
                {curr}
                {loadingCurrency === curr ? ` (${t("updating_currency")})` : ""}
              </Text>
              {displayCurrency === curr && (
                <Ionicons name="checkmark" size={20} color={primaryColor} />
              )}
            </Pressable>
          ))}
          {lastUpdatedLabel && (
            <Text variant="small" className="text-muted-foreground mt-3 text-center">
              {lastUpdatedLabel}
            </Text>
          )}
        </View>
      </BottomSheet>
    </>
  );
};
