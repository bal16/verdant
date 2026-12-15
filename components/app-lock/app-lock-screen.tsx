import Ionicons from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, TextInput, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PinDotsInput } from "@/components/app-lock/pin-dots-input";
import { AnimatedPressable } from "@/components/shared/animated-pressable";
import { easing } from "@/components/ui/animate";
import { Text } from "@/components/ui/text";
import { useAppLock } from "@/hooks/useAppLock";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useThemeColor } from "@/lib/colors";
import { createLogger } from "@/lib/logger";

const logger = createLogger("AppLockScreen");

const SHAKE_DURATION_MS = 280;
const SUCCESS_DELAY_MS = 120;

export interface AppLockScreenProps {
  onUnlock?: () => void;
}

export const AppLockScreen = ({ onUnlock }: AppLockScreenProps) => {
  const { t } = useTranslation();
  const primaryColor = useThemeColor("--primary");
  const primaryForegroundColor = useThemeColor("--primary-foreground");
  const foregroundColor = useThemeColor("--foreground");
  const mutedColor = useThemeColor("--muted-foreground");
  const destructiveColor = useThemeColor("--destructive");
  const insets = useSafeAreaInsets();
  const {
    isBiometricAvailable,
    isLoading,
    authenticateWithBiometrics,
    verifyPinAndUnlock,
    isCooldown,
    remainingSeconds,
    attempts,
  } = useAppLock();

  const isReducedMotionEnabled = useReducedMotion();
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [isFeedbackPending, setIsFeedbackPending] = useState(false);
  const inputRef = useRef<TextInput>(null);
  const hasAutoPromptedRef = useRef(false);
  const pendingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onUnlockRef = useRef(onUnlock);
  onUnlockRef.current = onUnlock;
  const shakeX = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shakeX.value }],
  }));

  // Clear any pending shake/success delay on unmount so its callback never
  // calls setState after the screen is gone.
  useEffect(() => {
    return () => {
      if (pendingTimeoutRef.current !== null) {
        clearTimeout(pendingTimeoutRef.current);
        pendingTimeoutRef.current = null;
      }
    };
  }, []);

  // Auto biometrics on mount after initial biometric & cooldown state finishes loading
  useEffect(() => {
    if (isLoading || hasAutoPromptedRef.current) return;
    hasAutoPromptedRef.current = true;
    if (!isBiometricAvailable || isCooldown) return;

    let mounted = true;
    void (async () => {
      try {
        const ok = await authenticateWithBiometrics();
        if (ok && mounted) {
          onUnlockRef.current?.();
        }
      } catch (err) {
        logger.warn("Auto biometric unlock failed", { err, cause: err });
      }
    })();

    return () => {
      mounted = false;
    };
  }, [isLoading, isBiometricAvailable, isCooldown, authenticateWithBiometrics]);

  // Clear error when pin changes or cooldown starts. While a feedback delay
  // is pending the filled PIN stays on screen during the shake, so clearing
  // on pin.length alone would erase the error before it can be read.
  useEffect(() => {
    if (error && !isFeedbackPending && (pin.length > 0 || isCooldown)) {
      setError("");
    }
  }, [pin, error, isCooldown, isFeedbackPending]);

  const handleBiometrics = async () => {
    if (isLoading || isCooldown) return;
    Haptics.selectionAsync();
    try {
      const ok = await authenticateWithBiometrics();
      if (ok) {
        onUnlock?.();
      } else {
        logger.warn("Biometrics failed — try PIN");
        setError(t("biometrics_failed", "Biometrics failed, try PIN"));
      }
    } catch (err) {
      logger.error("Biometric authentication error", { err, cause: err });
      setError(t("biometrics_failed", "Biometrics failed, try PIN"));
    }
  };

  const playShake = () => {
    if (isReducedMotionEnabled) return;
    shakeX.value = withSequence(
      withTiming(-8, { duration: 70, easing: easing.easeOut }),
      withTiming(8, { duration: 70, easing: easing.easeOut }),
      withTiming(-6, { duration: 50, easing: easing.easeOut }),
      withTiming(6, { duration: 50, easing: easing.easeOut }),
      withTiming(0, { duration: 40, easing: easing.easeOut }),
    );
  };

  // Single pending-delay mechanism for the shake-clear and success-unlock
  // windows: while the timeout is live, entry is locked so a hardware
  // keyboard or rapid tap cannot submit a stale or second PIN.
  const scheduleFeedbackDelay = (delayMs: number, action: () => void) => {
    if (pendingTimeoutRef.current !== null) {
      clearTimeout(pendingTimeoutRef.current);
    }
    setIsFeedbackPending(true);
    pendingTimeoutRef.current = setTimeout(() => {
      pendingTimeoutRef.current = null;
      setIsFeedbackPending(false);
      action();
    }, delayMs);
  };

  const handlePinFailure = (errorText: string) => {
    setError(errorText);
    if (isReducedMotionEnabled) {
      setPin("");
      return;
    }
    playShake();
    scheduleFeedbackDelay(SHAKE_DURATION_MS, () => setPin(""));
  };

  const appendDigit = (digit: string) => {
    if (isCooldown || pendingTimeoutRef.current !== null) return;
    if (pin.length >= 4) return;
    Haptics.selectionAsync();
    const next = `${pin}${digit}`;
    setPin(next);
    setError("");
    if (next.length === 4) {
      void handleSubmit(next);
    }
  };

  const handleBackspace = () => {
    if (pendingTimeoutRef.current !== null) return;
    if (pin.length === 0) return;
    Haptics.selectionAsync();
    setPin((prev) => prev.slice(0, -1));
  };

  const handleBackspaceLongPress = () => {
    if (pendingTimeoutRef.current !== null) return;
    Haptics.selectionAsync();
    setPin("");
  };

  const handlePinChange = (value: string) => {
    if (isCooldown || pendingTimeoutRef.current !== null) return;
    const digits = value.replace(/\D/g, "").slice(0, 4);
    setPin(digits);
    if (digits.length === 4 && pin.length < 4) {
      void handleSubmit(digits);
    }
  };

  const handleSubmit = async (pinToVerify: string = pin) => {
    if (isCooldown) {
      logger.warn("Submit blocked by cooldown");
      return;
    }
    if (pendingTimeoutRef.current !== null) return;
    if (pinToVerify.length !== 4) return;
    let ok = false;
    try {
      ok = await verifyPinAndUnlock(pinToVerify);
    } catch (err) {
      logger.error("Failed to verify PIN on submit", { err, cause: err });
      // The hook already fires Error for handled wrong PINs; this catch is an
      // unexpected throw before that point, so only here does the screen fire it.
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      handlePinFailure(t("biometrics_failed", "Biometrics failed, try PIN"));
      return;
    }
    if (ok) {
      if (isReducedMotionEnabled) {
        setPin("");
        setError("");
        onUnlock?.();
        return;
      }
      scheduleFeedbackDelay(SUCCESS_DELAY_MS, () => {
        setPin("");
        setError("");
        onUnlock?.();
      });
      return;
    }
    // Failure: if cooldown was triggered, the live cooldown banner displays remainingSeconds
    const remaining = Math.max(0, 5 - (attempts + 1));
    handlePinFailure(
      remaining > 0
        ? t("attempts_remaining", "{{count}} attempts left").replace("{{count}}", String(remaining))
        : "",
    );
  };

  const handleUsePinPress = () => {
    Haptics.selectionAsync();
    inputRef.current?.focus();
  };

  const numpadKeys: { label: string; value: string | null; icon?: string }[] = [
    { label: "1", value: "1" },
    { label: "2", value: "2" },
    { label: "3", value: "3" },
    { label: "4", value: "4" },
    { label: "5", value: "5" },
    { label: "6", value: "6" },
    { label: "7", value: "7" },
    { label: "8", value: "8" },
    { label: "9", value: "9" },
    { label: "", value: null },
    { label: "0", value: "0" },
    { label: "backspace", value: "backspace", icon: "backspace-outline" },
  ];

  return (
    <View
      className="absolute inset-0 z-50 flex-1 items-center justify-center bg-background px-6"
      accessibilityViewIsModal
      testID="app-lock-screen"
      style={{ paddingBottom: insets.bottom }}
    >
      <View className="w-full max-w-[360px] items-center">
        {/* Brand / icon */}
        <View className="mb-6 h-20 w-20 items-center justify-center rounded-[20px] border border-border bg-card">
          <View
            className="absolute inset-0 rounded-[20px]"
            style={{ backgroundColor: primaryColor, opacity: 0.12 }}
          />
          <Ionicons name="shield-checkmark" size={36} color={primaryColor} />
        </View>

        <Text
          variant="h2"
          className="text-center font-bold tracking-tight text-foreground"
          accessibilityRole="header"
        >
          {t("app_lock", "App Lock")}
        </Text>
        <Text variant="small" className="mt-2 text-center leading-5 text-muted-foreground">
          {isBiometricAvailable
            ? t("unlock_hint_biometric", "Unlock with biometrics or enter your 4-digit PIN")
            : t("unlock_hint_pin", "Enter your 4-digit PIN to continue")}
        </Text>

        {/* Card */}
        <View className="mt-8 w-full overflow-hidden rounded-2xl border border-border bg-card p-5">
          {/* Biometrics primary */}
          {isBiometricAvailable && (
            <Pressable
              onPress={handleBiometrics}
              disabled={isCooldown || isLoading}
              accessibilityRole="button"
              accessibilityLabel={t("use_biometrics", "Use Biometrics")}
              accessibilityHint="Authenticate with biometrics"
              style={{ backgroundColor: primaryColor }}
              className="mb-5 w-full flex-row items-center justify-center rounded-2xl py-4 active:scale-[0.98] disabled:opacity-50"
            >
              <Ionicons name="finger-print" size={20} color={primaryForegroundColor} />
              <Text
                className="ml-2 text-base font-semibold"
                style={{ color: primaryForegroundColor }}
              >
                {t("use_biometrics", "Use Biometrics")}
              </Text>
            </Pressable>
          )}

          {isBiometricAvailable && (
            <View className="mb-5 flex-row items-center gap-3">
              <View className="h-px flex-1 bg-border" />
              <Text variant="small" className="text-muted-foreground">
                {t("or", "or")}
              </Text>
              <View className="h-px flex-1 bg-border" />
            </View>
          )}

          {/* PIN dots: the only visible PIN indicator. The input below is
              visually hidden and exists for hardware keyboards and autofill. */}
          <Pressable onPress={handleUsePinPress} accessibilityLabel="PIN dots">
            <Animated.View style={shakeStyle}>
              <PinDotsInput filledCount={pin.length} />
            </Animated.View>
          </Pressable>

          <TextInput
            ref={inputRef}
            value={pin}
            onChangeText={handlePinChange}
            maxLength={4}
            keyboardType="number-pad"
            secureTextEntry
            textContentType="password"
            autoCorrect={false}
            autoComplete="off"
            editable={!isCooldown && !isFeedbackPending}
            accessibilityLabel="PIN input"
            accessibilityHint="Enter 4 digit PIN"
            placeholder="••••"
            placeholderTextColor={mutedColor}
            style={{ position: "absolute", opacity: 0, width: 1, height: 1 }}
            onSubmitEditing={() => void handleSubmit()}
            returnKeyType="done"
          />

          {/* Error */}
          {error && !isCooldown ? (
            <Text
              variant="small"
              className="mt-3 text-center font-medium text-destructive"
              accessibilityLiveRegion="polite"
            >
              {error}
            </Text>
          ) : null}

          {/* Attempts hint when no error but attempts >0 */}
          {!error && attempts > 0 && !isCooldown ? (
            <Text variant="small" className="mt-2 text-center text-muted-foreground">
              {t("attempts_remaining", "{{count}} attempts left").replace(
                "{{count}}",
                String(Math.max(0, 5 - attempts)),
              )}
            </Text>
          ) : null}

          {/* Cooldown banner */}
          {isCooldown ? (
            <View
              className="mt-4 flex-row items-center justify-center rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-3"
              accessibilityLiveRegion="polite"
              accessibilityLabel="Cooldown active"
            >
              <Ionicons name="time-outline" size={16} color={destructiveColor} />
              <Text variant="small" className="ml-2 font-medium text-destructive">
                {t("cooldown_message", "Try again in {{seconds}}s").replace(
                  "{{seconds}}",
                  String(remainingSeconds),
                )}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Numpad */}
        <View className="mt-6 w-full flex-row flex-wrap justify-center">
          {numpadKeys.map((key, idx) => {
            if (key.value === null) {
              return <View key={`empty-${idx}`} className="m-1 h-16 w-[31%]" />;
            }
            const isBackspace = key.value === "backspace";
            return (
              <AnimatedPressable
                key={`${key.value}-${idx}`}
                onPress={() => (isBackspace ? handleBackspace() : appendDigit(key.value!))}
                onLongPress={isBackspace ? handleBackspaceLongPress : undefined}
                disabled={isCooldown || isFeedbackPending}
                accessibilityRole="button"
                accessibilityLabel={isBackspace ? "Backspace" : `Digit ${key.value}`}
                className="m-1 h-16 w-[31%] items-center justify-center rounded-2xl border border-border bg-card active:bg-muted disabled:opacity-30"
              >
                {isBackspace ? (
                  <Ionicons name="backspace-outline" size={24} color={foregroundColor} />
                ) : (
                  <Text className="text-2xl font-semibold tabular-nums text-foreground">
                    {key.label}
                  </Text>
                )}
              </AnimatedPressable>
            );
          })}
        </View>

        <Text variant="small" className="mt-6 text-center text-muted-foreground">
          {t("secure_hint", "On-device only")}
        </Text>
      </View>
    </View>
  );
};
