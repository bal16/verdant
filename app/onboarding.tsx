import Ionicons from "@react-native-vector-icons/ionicons";
import { createId } from "@paralleldrive/cuid2";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, View } from "react-native";
import Animated, { FadeInLeft, FadeInRight } from "react-native-reanimated";
import { StepCategories } from "@/components/onboarding/step-categories";
import { StepDemoData } from "@/components/onboarding/step-demo-data";
import { StepSummary } from "@/components/onboarding/step-summary";
import { StepWallets } from "@/components/onboarding/step-wallets";
import { StepWelcome } from "@/components/onboarding/step-welcome";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { useThemeColor } from "@/lib/colors";
import { fetchExchangeRate } from "@/lib/currency-utils";
import { createLogger } from "@/lib/logger";
import {
  completeOnboardingSetup,
  getDefaultOnboardingCategories,
  getDefaultOnboardingWallets,
  type OnboardingCategory,
  type OnboardingWallet,
  type OnboardingWalletType,
} from "@/services/onboarding.service";
import { type Currency, type Language, useSettingsStore } from "@/store/useSettingsStore";

const logger = createLogger("OnboardingScreen");

const TOTAL_STEPS = 5;
const STEP_NUMBERS = [1, 2, 3, 4, 5] as const;
type OnboardingStep = (typeof STEP_NUMBERS)[number];

export default function OnboardingScreen() {
  const { t } = useTranslation();
  const primaryForegroundColor = useThemeColor("--primary-foreground");

  const language = useSettingsStore((s) => s.language);
  const setLanguage = useSettingsStore((s) => s.setLanguage);
  const setDisplayCurrencyStore = useSettingsStore((s) => s.setDisplayCurrency);
  const setExchangeRateStore = useSettingsStore((s) => s.setExchangeRate);
  const setHasCompletedOnboarding = useSettingsStore((s) => s.setHasCompletedOnboarding);

  const [step, setStep] = useState<OnboardingStep>(1);
  const [direction, setDirection] = useState<"forward" | "backward">("forward");
  const [wallets, setWallets] = useState<OnboardingWallet[]>(() =>
    getDefaultOnboardingWallets(useSettingsStore.getState().language),
  );
  const [categories, setCategories] = useState<OnboardingCategory[]>(() =>
    getDefaultOnboardingCategories(useSettingsStore.getState().language),
  );
  const [includeDemo, setIncludeDemo] = useState(false);

  const [displayCurrency, setDisplayCurrency] = useState<Currency>(
    () => useSettingsStore.getState().displayCurrency,
  );
  const [exchangeRate, setExchangeRate] = useState<number>(
    () => useSettingsStore.getState().exchangeRate,
  );
  const [lastRateUpdatedAt, setLastRateUpdatedAt] = useState<number | null>(
    () => useSettingsStore.getState().lastRateUpdatedAt,
  );
  const [loadingCurrency, setLoadingCurrency] = useState<Currency | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isMountedRef = useRef(true);
  const submittingRef = useRef(false);
  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const hasNonZeroBalance = useMemo(() => wallets.some((w) => w.balanceDisplay > 0), [wallets]);

  const commitSettingsAndNavigate = useCallback(
    (currency: Currency, rate: number, rateTimestamp: number | null) => {
      setDisplayCurrencyStore(currency);
      if (rateTimestamp !== null) {
        setExchangeRateStore(rate, rateTimestamp);
      } else {
        useSettingsStore.setState({ exchangeRate: rate, lastRateUpdatedAt: null });
      }
      setHasCompletedOnboarding(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.replace("/(tabs)/dashboard");
    },
    [setDisplayCurrencyStore, setExchangeRateStore, setHasCompletedOnboarding],
  );

  const handleSelectLanguage = useCallback(
    (nextLang: Language) => {
      if (nextLang === language) return;
      Haptics.selectionAsync();

      const prevDefaultWallets = new Map(
        getDefaultOnboardingWallets(language).map((w) => [w.presetKey, w.name]),
      );
      const nextDefaultWallets = new Map(
        getDefaultOnboardingWallets(nextLang).map((w) => [w.presetKey, w.name]),
      );

      setWallets((prev) =>
        prev.map((w) => {
          if (!w.presetKey) return w;
          const prevDefaultName = prevDefaultWallets.get(w.presetKey);
          const nextDefaultName = nextDefaultWallets.get(w.presetKey);
          if (prevDefaultName && nextDefaultName && w.name.trim() === prevDefaultName) {
            return { ...w, name: nextDefaultName };
          }
          return w;
        }),
      );

      const prevDefaultCategories = new Map(
        getDefaultOnboardingCategories(language).map((c) => [c.presetKey, c.name]),
      );
      const nextDefaultCategories = new Map(
        getDefaultOnboardingCategories(nextLang).map((c) => [c.presetKey, c.name]),
      );

      setCategories((prev) =>
        prev.map((c) => {
          if (!c.presetKey) return c;
          const prevDefaultName = prevDefaultCategories.get(c.presetKey);
          const nextDefaultName = nextDefaultCategories.get(c.presetKey);
          if (prevDefaultName && nextDefaultName && c.name.trim() === prevDefaultName) {
            return { ...c, name: nextDefaultName };
          }
          return c;
        }),
      );

      setLanguage(nextLang);
    },
    [language, setLanguage],
  );

  const handleSelectCurrency = useCallback(
    async (target: Currency) => {
      if (target === displayCurrency || loadingCurrency !== null) return;
      Haptics.selectionAsync();

      if (target === "IDR") {
        setDisplayCurrency("IDR");
        setExchangeRate(1.0);
        setLastRateUpdatedAt(null);
        return;
      }

      setLoadingCurrency(target);
      try {
        const rate = await fetchExchangeRate(target);
        if (!isMountedRef.current) return;
        setDisplayCurrency(target);
        setExchangeRate(rate);
        setLastRateUpdatedAt(Date.now());
      } catch (err) {
        logger.warn("Currency rate fetch failed during onboarding", { err, cause: err });
        if (!isMountedRef.current) return;
        Alert.alert(t("currency"), t("currency_update_failed"));
      } finally {
        if (isMountedRef.current) {
          setLoadingCurrency(null);
        }
      }
    },
    [displayCurrency, loadingCurrency, t],
  );

  const handleAddWallet = useCallback(
    (data: { name: string; type: OnboardingWalletType; icon: string; balanceDisplay: number }) => {
      setWallets((prev) => [
        ...prev,
        {
          tempId: createId(),
          ...data,
        },
      ]);
    },
    [],
  );

  const handleUpdateWallet = useCallback(
    (
      tempId: string,
      data: { name: string; type: OnboardingWalletType; icon: string; balanceDisplay: number },
    ) => {
      setWallets((prev) => prev.map((w) => (w.tempId === tempId ? { ...w, ...data } : w)));
    },
    [],
  );

  const handleDeleteWallet = useCallback((tempId: string) => {
    setWallets((prev) => (prev.length <= 1 ? prev : prev.filter((w) => w.tempId !== tempId)));
  }, []);

  const handleAddCategory = useCallback(
    (data: { name: string; type: "expense" | "income"; icon: string; color: string }) => {
      setCategories((prev) => [
        ...prev,
        {
          tempId: createId(),
          ...data,
        },
      ]);
    },
    [],
  );

  const handleDeleteCategory = useCallback((tempId: string) => {
    setCategories((prev) => {
      const target = prev.find((c) => c.tempId === tempId);
      if (!target) return prev;
      const sameTypeCount = prev.filter((c) => c.type === target.type).length;
      if (sameTypeCount <= 1) return prev;
      return prev.filter((c) => c.tempId !== tempId);
    });
  }, []);

  const handleSkipConfirm = useCallback(() => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      completeOnboardingSetup({
        wallets: getDefaultOnboardingWallets(language),
        categories: getDefaultOnboardingCategories(language),
        displayCurrency,
        exchangeRate,
        includeDemoData: false,
        language,
      });
      commitSettingsAndNavigate(displayCurrency, exchangeRate, lastRateUpdatedAt);
    } catch (err) {
      logger.error("Failed to complete skipped onboarding setup", { err, cause: err });
      submittingRef.current = false;
      setIsSubmitting(false);
      Alert.alert(t("onboarding_save_error_title"), t("onboarding_save_error_message"), [
        { text: t("cancel"), style: "cancel" },
        { text: t("onboarding_retry"), onPress: handleSkipConfirm },
      ]);
    }
  }, [commitSettingsAndNavigate, displayCurrency, exchangeRate, language, lastRateUpdatedAt, t]);

  const handleSkipPress = useCallback(() => {
    if (submittingRef.current || loadingCurrency !== null) return;
    Haptics.selectionAsync();
    Alert.alert(t("onboarding_skip_title"), t("onboarding_skip_message"), [
      { text: t("cancel"), style: "cancel" },
      { text: t("onboarding_skip"), onPress: handleSkipConfirm },
    ]);
  }, [handleSkipConfirm, loadingCurrency, t]);

  const handleFinish = useCallback(() => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      completeOnboardingSetup({
        wallets,
        categories,
        displayCurrency,
        exchangeRate,
        includeDemoData: includeDemo,
        language,
      });
      commitSettingsAndNavigate(displayCurrency, exchangeRate, lastRateUpdatedAt);
    } catch (err) {
      logger.error("Failed to complete onboarding setup", { err, cause: err });
      submittingRef.current = false;
      setIsSubmitting(false);
      Alert.alert(t("onboarding_save_error_title"), t("onboarding_save_error_message"), [
        { text: t("cancel"), style: "cancel" },
        { text: t("onboarding_retry"), onPress: handleFinish },
      ]);
    }
  }, [
    categories,
    commitSettingsAndNavigate,
    displayCurrency,
    exchangeRate,
    includeDemo,
    language,
    lastRateUpdatedAt,
    t,
    wallets,
  ]);

  const handleNext = () => {
    if (step >= TOTAL_STEPS || loadingCurrency !== null || isSubmitting) return;
    Haptics.selectionAsync();
    setDirection("forward");
    setStep((prev) => (prev < TOTAL_STEPS ? ((prev + 1) as OnboardingStep) : prev));
  };

  const handleBack = () => {
    if (step <= 1 || isSubmitting) return;
    Haptics.selectionAsync();
    setDirection("backward");
    setStep((prev) => (prev > 1 ? ((prev - 1) as OnboardingStep) : prev));
  };

  const enteringAnimation =
    direction === "forward" ? FadeInRight.duration(220) : FadeInLeft.duration(220);

  return (
    <View className="flex-1 bg-background">
      {/* Top Progress Header */}
      <View className="px-5 pt-3 pb-3">
        <View className="flex-row gap-1.5 mb-3">
          {STEP_NUMBERS.map((segment) => (
            <View
              key={segment}
              className={`flex-1 h-1.5 rounded-full ${segment <= step ? "bg-primary" : "bg-muted"}`}
            />
          ))}
        </View>

        <View className="flex-row items-center justify-between min-h-8">
          <Text variant="small" className="text-muted-foreground font-medium">
            {t("onboarding_step_of", { step, total: TOTAL_STEPS })}
          </Text>

          {step < TOTAL_STEPS ? (
            <Pressable
              onPress={handleSkipPress}
              disabled={isSubmitting || loadingCurrency !== null}
              hitSlop={8}
              accessibilityRole="button"
              className={`min-h-11 items-center justify-center px-3 rounded-lg active:bg-muted ${
                isSubmitting || loadingCurrency !== null ? "opacity-40" : ""
              }`}
            >
              <Text variant="small" className="font-semibold text-primary">
                {t("onboarding_skip")}
              </Text>
            </Pressable>
          ) : (
            <View />
          )}
        </View>
      </View>

      {/* Step Content */}
      <Animated.View key={step} entering={enteringAnimation} className="flex-1">
        {step === 1 ? (
          <StepWelcome
            language={language}
            displayCurrency={displayCurrency}
            loadingCurrency={loadingCurrency}
            onSelectLanguage={handleSelectLanguage}
            onSelectCurrency={handleSelectCurrency}
          />
        ) : null}

        {step === 2 ? (
          <StepWallets
            wallets={wallets}
            displayCurrency={displayCurrency}
            onAddWallet={handleAddWallet}
            onUpdateWallet={handleUpdateWallet}
            onDeleteWallet={handleDeleteWallet}
          />
        ) : null}

        {step === 3 ? (
          <StepCategories
            categories={categories}
            onAddCategory={handleAddCategory}
            onDeleteCategory={handleDeleteCategory}
          />
        ) : null}

        {step === 4 ? (
          <StepDemoData
            includeDemo={includeDemo}
            hasNonZeroBalance={hasNonZeroBalance}
            onToggleDemo={setIncludeDemo}
          />
        ) : null}

        {step === 5 ? (
          <StepSummary
            language={language}
            displayCurrency={displayCurrency}
            walletCount={wallets.length}
            categoryCount={categories.length}
            includeDemo={includeDemo}
          />
        ) : null}
      </Animated.View>

      {/* Footer Navigation */}
      <View className="flex-row items-center gap-3 px-5 py-4 border-t border-border bg-background">
        {step > 1 ? (
          <Button
            variant="outline"
            size="lg"
            className="flex-1 rounded-xl"
            disabled={isSubmitting}
            onPress={handleBack}
          >
            {t("onboarding_back")}
          </Button>
        ) : null}

        {step < TOTAL_STEPS ? (
          <Button
            size="lg"
            className="flex-1 rounded-xl"
            disabled={loadingCurrency !== null || isSubmitting}
            iconAfter={<Ionicons name="arrow-forward" size={18} color={primaryForegroundColor} />}
            onPress={handleNext}
          >
            {t("onboarding_next")}
          </Button>
        ) : (
          <Button
            size="lg"
            className="flex-1 rounded-xl"
            loading={isSubmitting}
            disabled={isSubmitting}
            onPress={handleFinish}
          >
            {t("onboarding_get_started")}
          </Button>
        )}
      </View>
    </View>
  );
}
