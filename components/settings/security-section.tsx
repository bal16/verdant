import { BottomSheetModal } from "@gorhom/bottom-sheet";
import Ionicons from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Platform, Pressable, View } from "react-native";
import { PinCellsInput, type PinCellsInputHandle } from "@/components/app-lock/pin-cells-input";
import { PinPad } from "@/components/app-lock/pin-pad";
import { SettingRow } from "@/components/settings/setting-row";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Text } from "@/components/ui/text";
import { useBottomSheetBackHandler } from "@/hooks/useBottomSheetBackHandler";
import { useThemeColor } from "@/lib/colors";
import { cn } from "@/lib/utils";
import { deletePin, hasPin, setPin, verifyPin } from "@/services/secure-pin.service";
import { useSettingsStore } from "@/store/useSettingsStore";

type PinWizardMode = "set" | "change";

const PIN_LENGTH = 4;

// Step label i18n keys per flow: Set PIN runs enter -> confirm, Change PIN
// runs current -> new -> confirm.
const PIN_STEP_KEYS: Record<PinWizardMode, string[]> = {
  set: ["enter_pin", "confirm_pin"],
  change: ["old_pin", "new_pin", "confirm_new_pin"],
};

export const SecuritySection = () => {
  const { t } = useTranslation();
  const isAppLockEnabled = useSettingsStore((s) => s.isAppLockEnabled);
  const setIsAppLockEnabled = useSettingsStore((s) => s.setIsAppLockEnabled);
  const [hasPinState, setHasPinState] = useState<boolean | null>(null);

  const pinWizardSheetRef = useRef<BottomSheetModal>(null);
  useBottomSheetBackHandler(pinWizardSheetRef);
  const pinInputRef = useRef<PinCellsInputHandle>(null);

  const [wizardMode, setWizardMode] = useState<PinWizardMode>("set");
  const [wizardStep, setWizardStep] = useState(0);
  const [wizardValues, setWizardValues] = useState(["", "", ""]);
  const [wizardError, setWizardError] = useState("");

  const mutedColor = useThemeColor("--muted-foreground");
  const primaryColor = useThemeColor("--primary");

  const steps = PIN_STEP_KEYS[wizardMode];
  const currentValue = wizardValues[wizardStep];

  useEffect(() => {
    let mounted = true;
    (async () => {
      if (Platform.OS === "web") {
        if (mounted) setHasPinState(false);
        return;
      }
      try {
        const exists = await hasPin();
        if (mounted) setHasPinState(exists);
      } catch {
        if (mounted) setHasPinState(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const refreshHasPin = async () => {
    try {
      const exists = await hasPin();
      setHasPinState(exists);
    } catch {
      setHasPinState(false);
    }
  };

  const clearStep = (step: number) => {
    setWizardValues((prev) => {
      const next = [...prev];
      next[step] = "";
      return next;
    });
  };

  const finishWizard = async (nextPin: string) => {
    try {
      await setPin(nextPin);
    } catch {
      setWizardError(t("pin_invalid"));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    // The PIN row renders from hasPinState, so it must flip to Change PIN
    // right after a successful save, not on the next mount.
    await refreshHasPin();
    if (wizardMode === "set") {
      setIsAppLockEnabled(true);
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    pinWizardSheetRef.current?.dismiss();
  };

  const advanceWizard = async (values: string[]) => {
    if (wizardMode === "set") {
      if (wizardStep === 0) {
        setWizardStep(1);
        setWizardError("");
        return;
      }
      if (values[1] === values[0]) {
        await finishWizard(values[1]);
      } else {
        setWizardError(t("pin_mismatch"));
        clearStep(1);
      }
      return;
    }

    if (wizardStep === 0) {
      let isCurrentPin = false;
      try {
        isCurrentPin = await verifyPin(values[0]);
      } catch {
        isCurrentPin = false;
      }
      if (isCurrentPin) {
        setWizardStep(1);
        setWizardError("");
      } else {
        setWizardError(t("incorrect_pin"));
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        clearStep(0);
      }
      return;
    }

    if (wizardStep === 1) {
      setWizardStep(2);
      setWizardError("");
      return;
    }

    if (values[2] === values[1]) {
      await finishWizard(values[2]);
    } else {
      setWizardError(t("pin_mismatch"));
      clearStep(2);
    }
  };

  const commitValue = (raw: string) => {
    const value = raw.replace(/\D/g, "").slice(0, PIN_LENGTH);
    const nextValues = [...wizardValues];
    nextValues[wizardStep] = value;
    setWizardValues(nextValues);
    setWizardError("");
    if (value.length === PIN_LENGTH) {
      void advanceWizard(nextValues);
    }
  };

  const handleDigit = (digit: string) => {
    if (currentValue.length >= PIN_LENGTH) return;
    Haptics.selectionAsync();
    commitValue(currentValue + digit);
  };

  const handleBackspace = () => {
    const nextValues = [...wizardValues];
    nextValues[wizardStep] = nextValues[wizardStep].slice(0, -1);
    setWizardValues(nextValues);
    setWizardError("");
  };

  const handleBack = () => {
    if (wizardStep === 0) return;
    clearStep(wizardStep);
    setWizardStep((step) => step - 1);
    setWizardError("");
  };

  const resetWizard = (mode: PinWizardMode) => {
    setWizardMode(mode);
    setWizardStep(0);
    setWizardValues(["", "", ""]);
    setWizardError("");
  };

  const openSetWizard = () => {
    Haptics.selectionAsync();
    resetWizard("set");
    pinWizardSheetRef.current?.present();
  };

  const openChangeWizard = () => {
    Haptics.selectionAsync();
    resetWizard("change");
    pinWizardSheetRef.current?.present();
  };

  const handleToggle = async (value: boolean) => {
    Haptics.selectionAsync();
    if (Platform.OS === "web") return;
    if (value) {
      const exists = await hasPin();
      if (!exists) {
        openSetWizard();
        return;
      }
      setIsAppLockEnabled(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      setIsAppLockEnabled(false);
    }
  };

  const handleDeletePin = () => {
    if (Platform.OS === "web") return;
    const doDelete = async () => {
      try {
        await deletePin();
        await refreshHasPin();
        setIsAppLockEnabled(false);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        pinWizardSheetRef.current?.dismiss();
      } catch {
        // Ignore SecureStore unavailability / delete failures
      }
    };
    Alert.alert(t("remove_pin"), t("remove_pin_confirm"), [
      { text: t("cancel"), style: "cancel" },
      { text: t("delete"), style: "destructive", onPress: () => void doDelete() },
    ]);
  };

  if (Platform.OS === "web") {
    return null;
  }

  return (
    <>
      <View className="mx-4 mb-6 overflow-hidden rounded-2xl border border-border bg-card">
        <SettingRow
          icon="shield-checkmark-outline"
          title={t("app_lock")}
          subtitle={isAppLockEnabled ? t("app_lock_enabled") : t("app_lock_disabled")}
          trailing={
            <Switch
              value={isAppLockEnabled}
              onValueChange={(v) => void handleToggle(v)}
              accessibilityRole="switch"
              accessibilityLabel={t("app_lock")}
              trackColorOn={primaryColor}
              thumbColor="#ffffff"
            />
          }
        />

        <Separator />
        {hasPinState === false ? (
          <SettingRow
            icon="keypad-outline"
            title={t("set_pin")}
            onPress={openSetWizard}
            trailing={<Ionicons name="chevron-forward" size={16} color={mutedColor} />}
          />
        ) : hasPinState === true ? (
          <SettingRow
            icon="key-outline"
            title={t("change_pin")}
            subtitle={t("change_pin_hint")}
            onPress={openChangeWizard}
            trailing={<Ionicons name="chevron-forward" size={16} color={mutedColor} />}
          />
        ) : null}
      </View>

      {/* One wizard sheet shared by Set PIN and Change PIN */}
      <BottomSheet
        ref={pinWizardSheetRef}
        snapPoints={["65%"]}
        enableDynamicSizing={false}
        onAnimate={(_fromIndex, toIndex) => {
          if (toIndex >= 0) pinInputRef.current?.focus();
        }}
      >
        <View className="pb-4">
          <Text variant="h3" className="mb-1.5 text-center">
            {wizardMode === "set" ? t("set_pin") : t("change_pin")}
          </Text>
          <Text variant="small" className="mb-3 text-center text-muted-foreground">
            {t("unlock_hint_pin")}
          </Text>

          <View
            className="mb-4 flex-row justify-center gap-1.5"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {steps.map((_, index) => (
              <View
                key={index}
                className={cn(
                  "h-1 w-[26px] rounded-full",
                  index <= wizardStep ? "bg-primary" : "bg-secondary",
                )}
              />
            ))}
          </View>

          <View className="mb-2.5 min-h-8 flex-row items-center gap-1.5">
            {wizardStep > 0 ? (
              <Pressable
                onPress={handleBack}
                accessibilityRole="button"
                accessibilityLabel="Back to previous step"
                className="rounded-full p-2 active:bg-muted"
              >
                <Ionicons name="chevron-back" size={20} color={mutedColor} />
              </Pressable>
            ) : null}
            <Text className="text-sm font-semibold text-muted-foreground">
              {t(steps[wizardStep])}
            </Text>
          </View>

          <PinCellsInput
            ref={pinInputRef}
            value={currentValue}
            onChangeText={commitValue}
            hasError={!!wizardError}
            showSoftInputOnFocus={false}
            accessibilityLabel={t(steps[wizardStep])}
          />

          <Text
            variant="small"
            className="mt-3 min-h-5 text-center font-medium text-destructive"
            accessibilityLiveRegion="polite"
          >
            {wizardError}
          </Text>

          <View className="mt-3">
            <PinPad onDigit={handleDigit} onBackspace={handleBackspace} />
          </View>

          {wizardMode === "change" && wizardStep === 0 ? (
            <Pressable
              onPress={handleDeletePin}
              accessibilityRole="button"
              accessibilityLabel={t("remove_pin")}
              className="mt-4 h-11 items-center justify-center rounded-xl border border-destructive/25 bg-destructive/10 active:scale-[0.98]"
            >
              <Text className="text-sm font-semibold text-destructive">{t("remove_pin")}</Text>
            </Pressable>
          ) : null}
        </View>
      </BottomSheet>
    </>
  );
};
