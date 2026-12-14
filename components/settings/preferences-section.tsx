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
import { type Currency, useSettingsStore } from "@/store/useSettingsStore";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Text } from "@/components/ui/text";
import { useTheme } from "@/components/ui/theme-provider";

const logger = createLogger("PreferencesSection");

const DarkModeToggle = () => {
  const { resolvedTheme, toggleTheme } = useTheme();
  const { t } = useTranslation();
  const foregroundColor = useThemeColor("--foreground");

  return (
    <Pressable
      className="flex-row items-center justify-between px-4 py-4 active:scale-[0.98] active:bg-muted"
      onPress={() => {
        Haptics.selectionAsync();
        toggleTheme();
      }}
    >
      <View className="flex-row items-center flex-1">
        <View className="p-2 rounded-xl bg-muted/40 mr-3">
          <Ionicons
            name={resolvedTheme === "dark" ? "moon" : "sunny"}
            size={20}
            color={foregroundColor}
          />
        </View>
        <View>
          <Text variant="p" className="font-medium">
            {t("theme")}
          </Text>
          <Text variant="small" className="text-muted-foreground mt-0.5">
            {t("appearance")}
          </Text>
        </View>
      </View>
      <Switch
        value={resolvedTheme === "dark"}
        onValueChange={() => {
          Haptics.selectionAsync();
          toggleTheme();
        }}
        accessibilityRole="switch"
      />
    </Pressable>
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
  const foregroundColor = useThemeColor("--foreground");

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
      logger.error(
        t("currency_update_failed") + (stale ? ` — using last rate from ${stale}` : ""),
        {
          err: e,
          cause: e,
        },
      );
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
        <DarkModeToggle />
        <Separator />

        <Pressable
          className="flex-row items-center justify-between px-4 py-4 active:scale-[0.98] active:bg-muted"
          onPress={() => {
            Haptics.selectionAsync();
            languageSheetRef.current?.present();
          }}
        >
          <View className="flex-row items-center flex-1">
            <View className="p-2 rounded-xl bg-muted/40 mr-3">
              <Ionicons name="globe-outline" size={20} color={foregroundColor} />
            </View>
            <Text variant="p" className="font-medium">
              {t("language")}
            </Text>
          </View>
          <View className="flex-row items-center space-x-2">
            <Text className="text-muted-foreground">
              {language === "id" ? "Indonesia" : "English"}
            </Text>
            <Ionicons name="chevron-forward" size={16} color={mutedColor} />
          </View>
        </Pressable>

        <Separator />

        <Pressable
          className="flex-row items-center justify-between px-4 py-4 active:scale-[0.98] active:bg-muted"
          onPress={() => {
            Haptics.selectionAsync();
            currencySheetRef.current?.present();
          }}
        >
          <View className="flex-row items-center flex-1">
            <View className="p-2 rounded-xl bg-muted/40 mr-3">
              <Ionicons name="cash-outline" size={20} color={foregroundColor} />
            </View>
            <View>
              <Text variant="p" className="font-medium">
                {t("currency")}
                {loadingCurrency && (
                  <Text variant="small" className="text-muted-foreground ml-2">
                    {" "}
                    (Updating...)
                  </Text>
                )}
              </Text>
              {lastRateUpdatedAt && (
                <Text variant="small" className="text-muted-foreground mt-0.5">
                  Last updated: {new Date(lastRateUpdatedAt).toLocaleDateString()}
                </Text>
              )}
            </View>
          </View>
          <View className="flex-row items-center space-x-2">
            <Text className="text-muted-foreground">{displayCurrency}</Text>
            <Ionicons name="chevron-forward" size={16} color={mutedColor} />
          </View>
        </Pressable>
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
                {loadingCurrency === curr ? " (Updating...)" : ""}
              </Text>
              {displayCurrency === curr && (
                <Ionicons name="checkmark" size={20} color={primaryColor} />
              )}
            </Pressable>
          ))}
          {lastRateUpdatedAt && (
            <Text variant="small" className="text-muted-foreground mt-3 text-center">
              Last updated: {new Date(lastRateUpdatedAt).toLocaleDateString()}
            </Text>
          )}
        </View>
      </BottomSheet>
    </>
  );
};
