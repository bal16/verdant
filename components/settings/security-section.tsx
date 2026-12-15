import { BottomSheetModal } from "@gorhom/bottom-sheet";
import Ionicons from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Platform, Pressable, TextInput, View } from "react-native";
import { z } from "zod";
import { useThemeColor } from "@/lib/colors";
import { deletePin, hasPin, setPin, verifyPin } from "@/services/secure-pin.service";
import { useBottomSheetBackHandler } from "@/hooks/useBottomSheetBackHandler";
import { useSettingsStore } from "@/store/useSettingsStore";
import { PinDotsInput } from "@/components/app-lock/pin-dots-input";
import { SettingRow } from "@/components/settings/setting-row";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Text } from "@/components/ui/text";

const pinSchema = z.string().regex(/^\d{4}$/, "PIN must be 4 digits");

export const SecuritySection = () => {
  const { t } = useTranslation();
  const isAppLockEnabled = useSettingsStore((s) => s.isAppLockEnabled);
  const setIsAppLockEnabled = useSettingsStore((s) => s.setIsAppLockEnabled);
  const [hasPinState, setHasPinState] = useState<boolean | null>(null);

  const setPinSheetRef = useRef<BottomSheetModal>(null);
  const changePinSheetRef = useRef<BottomSheetModal>(null);
  useBottomSheetBackHandler(setPinSheetRef);
  useBottomSheetBackHandler(changePinSheetRef);

  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [setPinError, setSetPinError] = useState("");

  const [oldPin, setOldPin] = useState("");
  const [nextPin, setNextPin] = useState("");
  const [confirmNextPin, setConfirmNextPin] = useState("");
  const [changePinError, setChangePinError] = useState("");

  const mutedColor = useThemeColor("--muted-foreground");
  const primaryColor = useThemeColor("--primary");
  const primaryForegroundColor = useThemeColor("--primary-foreground");

  const confirmPinInputRef = useRef<TextInput>(null);
  const nextPinInputRef = useRef<TextInput>(null);
  const confirmNextPinInputRef = useRef<TextInput>(null);

  // Hybrid Settings flow: entering the 4th digit moves focus to the next
  // field, but submission stays explicit via the Save/Change button.
  const handlePinChange = (
    value: string,
    setter: (value: string) => void,
    nextInputRef?: { current: TextInput | null },
  ) => {
    const sanitized = value.replace(/\D/g, "").slice(0, 4);
    setter(sanitized);
    if (sanitized.length === 4) {
      nextInputRef?.current?.focus();
    }
  };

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

  const handleToggle = async (value: boolean) => {
    Haptics.selectionAsync();
    if (Platform.OS === "web") return;
    if (value) {
      const exists = await hasPin();
      if (!exists) {
        setNewPin("");
        setConfirmPin("");
        setSetPinError("");
        setPinSheetRef.current?.present();
        return;
      }
      setIsAppLockEnabled(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      setIsAppLockEnabled(false);
    }
  };

  const handleSetPin = async () => {
    setSetPinError("");
    const r1 = pinSchema.safeParse(newPin);
    const r2 = pinSchema.safeParse(confirmPin);
    if (!r1.success || !r2.success) {
      setSetPinError(t("pin_invalid", "PIN must be 4 digits"));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    if (newPin !== confirmPin) {
      setSetPinError(t("pin_mismatch", "PINs do not match"));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    try {
      await setPin(newPin);
      await refreshHasPin();
      setIsAppLockEnabled(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setNewPin("");
      setConfirmPin("");
      setPinSheetRef.current?.dismiss();
    } catch {
      setSetPinError(t("pin_invalid", "PIN must be 4 digits"));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
  };

  const handleChangePin = async () => {
    setChangePinError("");
    const rOld = pinSchema.safeParse(oldPin);
    const rNew = pinSchema.safeParse(nextPin);
    const rConfirm = pinSchema.safeParse(confirmNextPin);
    if (!rOld.success || !rNew.success || !rConfirm.success) {
      setChangePinError(t("pin_invalid", "PIN must be 4 digits"));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    if (nextPin !== confirmNextPin) {
      setChangePinError(t("pin_mismatch", "PINs do not match"));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    try {
      const ok = await verifyPin(oldPin);
      if (!ok) {
        setChangePinError(t("incorrect_pin", "Incorrect PIN"));
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        return;
      }
      await setPin(nextPin);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setOldPin("");
      setNextPin("");
      setConfirmNextPin("");
      changePinSheetRef.current?.dismiss();
    } catch {
      setChangePinError(t("pin_invalid", "PIN must be 4 digits"));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
  };

  const handleDeletePin = () => {
    const doDelete = async () => {
      try {
        await deletePin();
        await refreshHasPin();
        setIsAppLockEnabled(false);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {
        // ignore
      }
    };

    if (Platform.OS === "web") return;
    // Use Alert for native confirm
    Alert.alert(
      t("remove_pin", "Remove PIN"),
      t("remove_pin_confirm", "Remove stored PIN? This will also disable App Lock."),
      [
        { text: t("cancel", "Cancel"), style: "cancel" },
        {
          text: t("delete", "Delete"),
          style: "destructive",
          onPress: () => void doDelete(),
        },
      ],
    );
  };

  const openChangeSheet = () => {
    Haptics.selectionAsync();
    setOldPin("");
    setNextPin("");
    setConfirmNextPin("");
    setChangePinError("");
    changePinSheetRef.current?.present();
  };

  const openSetSheet = () => {
    Haptics.selectionAsync();
    setNewPin("");
    setConfirmPin("");
    setSetPinError("");
    setPinSheetRef.current?.present();
  };

  if (Platform.OS === "web") {
    return null;
  }

  const isLockedEnabled = isAppLockEnabled;

  return (
    <>
      <View className="mx-4 mb-6 overflow-hidden rounded-2xl border border-border bg-card">
        <SettingRow
          icon="shield-checkmark-outline"
          title={t("app_lock", "App Lock")}
          subtitle={
            isLockedEnabled
              ? t("app_lock_enabled", "App Lock enabled")
              : t("app_lock_disabled", "App Lock disabled")
          }
          trailing={
            <Switch
              value={isLockedEnabled}
              onValueChange={(v) => void handleToggle(v)}
              accessibilityRole="switch"
              accessibilityLabel={t("app_lock", "App Lock")}
              trackColorOn={primaryColor}
              thumbColor="#ffffff"
            />
          }
        />

        {hasPinState === false && (
          <>
            <Separator />
            <SettingRow
              icon="keypad-outline"
              title={t("set_pin", "Set PIN")}
              onPress={openSetSheet}
              trailing={<Ionicons name="chevron-forward" size={16} color={mutedColor} />}
            />
          </>
        )}

        {hasPinState === true && (
          <>
            <Separator />
            <SettingRow
              icon="key-outline"
              title={t("change_pin", "Change PIN")}
              subtitle={t("change_pin_hint")}
              onPress={openChangeSheet}
              trailing={<Ionicons name="chevron-forward" size={16} color={mutedColor} />}
            />
          </>
        )}
      </View>

      {/* Set PIN Sheet */}
      <BottomSheet ref={setPinSheetRef} snapPoints={["75%"]} enableDynamicSizing={false}>
        <View className="pb-6">
          <Text variant="h3" className="mb-1 text-center">
            {t("set_pin", "Set PIN")}
          </Text>
          <Text variant="small" className="mb-5 text-center text-muted-foreground">
            {t("unlock_hint_pin", "Enter your 4-digit PIN to continue")}
          </Text>

          <Text variant="small" className="mb-2 font-semibold text-muted-foreground">
            {t("enter_pin", "Enter PIN")}
          </Text>
          <TextInput
            value={newPin}
            onChangeText={(v) => handlePinChange(v, setNewPin, confirmPinInputRef)}
            maxLength={4}
            keyboardType="number-pad"
            secureTextEntry
            placeholder="••••"
            placeholderTextColor={mutedColor}
            className="h-12 w-full rounded-xl border border-input bg-background px-4 text-center text-base tracking-[0.45em] text-foreground"
            accessibilityLabel="New PIN"
          />
          <PinDotsInput filledCount={newPin.length} />

          <Text variant="small" className="mb-2 mt-4 font-semibold text-muted-foreground">
            {t("confirm_pin", "Confirm PIN")}
          </Text>
          <TextInput
            ref={confirmPinInputRef}
            value={confirmPin}
            onChangeText={(v) => handlePinChange(v, setConfirmPin)}
            maxLength={4}
            keyboardType="number-pad"
            secureTextEntry
            placeholder="••••"
            placeholderTextColor={mutedColor}
            className="h-12 w-full rounded-xl border border-input bg-background px-4 text-center text-base tracking-[0.45em] text-foreground"
            accessibilityLabel="Confirm PIN"
          />
          <PinDotsInput filledCount={confirmPin.length} />

          {setPinError ? (
            <Text variant="small" className="mt-3 text-center font-medium text-destructive">
              {setPinError}
            </Text>
          ) : null}

          <Pressable
            onPress={() => void handleSetPin()}
            disabled={newPin.length !== 4 || confirmPin.length !== 4}
            style={{ backgroundColor: primaryColor }}
            className="mt-6 w-full items-center justify-center rounded-2xl py-4 active:scale-[0.98] disabled:opacity-40"
            accessibilityRole="button"
          >
            <Text className="text-base font-semibold" style={{ color: primaryForegroundColor }}>
              {t("save", "Save")}
            </Text>
          </Pressable>

          <Text variant="small" className="mt-3 text-center text-muted-foreground">
            {t("secure_hint", "On-device only")}
          </Text>
        </View>
      </BottomSheet>

      {/* Change PIN Sheet */}
      <BottomSheet ref={changePinSheetRef} snapPoints={["95%"]} enableDynamicSizing={false}>
        <View className="pb-6">
          <Text variant="h3" className="mb-1 text-center">
            {t("change_pin", "Change PIN")}
          </Text>
          <Text variant="small" className="mb-5 text-center text-muted-foreground">
            {t("unlock_hint_pin", "Enter your 4-digit PIN to continue")}
          </Text>

          <Text variant="small" className="mb-2 font-semibold text-muted-foreground">
            {t("old_pin", "Current PIN")}
          </Text>
          <TextInput
            value={oldPin}
            onChangeText={(v) => handlePinChange(v, setOldPin, nextPinInputRef)}
            maxLength={4}
            keyboardType="number-pad"
            secureTextEntry
            placeholder="••••"
            placeholderTextColor={mutedColor}
            className="h-12 w-full rounded-xl border border-input bg-background px-4 text-center text-base tracking-[0.45em] text-foreground"
            accessibilityLabel="Current PIN"
          />
          <PinDotsInput filledCount={oldPin.length} />

          <Text variant="small" className="mb-2 mt-4 font-semibold text-muted-foreground">
            {t("new_pin", "New PIN")}
          </Text>
          <TextInput
            ref={nextPinInputRef}
            value={nextPin}
            onChangeText={(v) => handlePinChange(v, setNextPin, confirmNextPinInputRef)}
            maxLength={4}
            keyboardType="number-pad"
            secureTextEntry
            placeholder="••••"
            placeholderTextColor={mutedColor}
            className="h-12 w-full rounded-xl border border-input bg-background px-4 text-center text-base tracking-[0.45em] text-foreground"
            accessibilityLabel="New PIN"
          />
          <PinDotsInput filledCount={nextPin.length} />

          <Text variant="small" className="mb-2 mt-4 font-semibold text-muted-foreground">
            {t("confirm_new_pin", "Confirm New PIN")}
          </Text>
          <TextInput
            ref={confirmNextPinInputRef}
            value={confirmNextPin}
            onChangeText={(v) => handlePinChange(v, setConfirmNextPin)}
            maxLength={4}
            keyboardType="number-pad"
            secureTextEntry
            placeholder="••••"
            placeholderTextColor={mutedColor}
            className="h-12 w-full rounded-xl border border-input bg-background px-4 text-center text-base tracking-[0.45em] text-foreground"
            accessibilityLabel="Confirm New PIN"
          />
          <PinDotsInput filledCount={confirmNextPin.length} />

          {changePinError ? (
            <Text variant="small" className="mt-3 text-center font-medium text-destructive">
              {changePinError}
            </Text>
          ) : null}

          <Pressable
            onPress={() => void handleChangePin()}
            disabled={oldPin.length !== 4 || nextPin.length !== 4 || confirmNextPin.length !== 4}
            style={{ backgroundColor: primaryColor }}
            className="mt-6 w-full items-center justify-center rounded-2xl py-4 active:scale-[0.98] disabled:opacity-40"
            accessibilityRole="button"
          >
            <Text className="text-base font-semibold" style={{ color: primaryForegroundColor }}>
              {t("change", "Change")}
            </Text>
          </Pressable>

          <Pressable
            onPress={handleDeletePin}
            className="mt-3 w-full items-center justify-center rounded-2xl border border-destructive/20 bg-destructive/10 py-3 active:scale-[0.98]"
            accessibilityRole="button"
            accessibilityLabel={t("remove_pin", "Remove PIN")}
          >
            <Text className="text-sm font-semibold text-destructive">{t("remove_pin_hint")}</Text>
          </Pressable>
        </View>
      </BottomSheet>
    </>
  );
};
