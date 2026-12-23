import Ionicons from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, TextInput, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PinPad } from "@/components/app-lock/pin-pad";
import { easing } from "@/components/ui/animate";
import { Text } from "@/components/ui/text";
import { useAppLock } from "@/hooks/useAppLock";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useThemeColor } from "@/lib/colors";
import { getLayoutScale } from "@/lib/layout-scale";
import { createLogger } from "@/lib/logger";
import { cn } from "@/lib/utils";

const logger = createLogger("AppLockScreen");

const SHAKE_DURATION_MS = 280;
const SUCCESS_DELAY_MS = 120;
const PIN_LENGTH = 4;
const MAX_ATTEMPTS = 5;
// Holding on one numpad key during a slide re-enters that digit, so repeated
// digits (e.g. 2255) stay reachable without lifting the finger.
const HOLD_REPEAT_DELAY_MS = 500;

export interface AppLockScreenProps {
  onUnlock?: () => void;
}

export const AppLockScreen = ({ onUnlock }: AppLockScreenProps) => {
  const { t } = useTranslation();
  const primaryColor = useThemeColor("--primary");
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

  const layoutScale = getLayoutScale();
  const padKeyHeight = Math.round(58 * layoutScale);
  const dotGap = Math.round(20 * layoutScale);

  const isReducedMotionEnabled = useReducedMotion();
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [isFeedbackPending, setIsFeedbackPending] = useState(false);
  const inputRef = useRef<TextInput>(null);
  const hasAutoPromptedRef = useRef(false);
  const pendingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdRepeatRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const padLayoutRef = useRef({ width: 0, height: 0 });
  const slideDigitsRef = useRef("");
  const slideLastCellRef = useRef<string | null>(null);
  const slideStartRef = useRef({ x: 0, y: 0 });
  // Digit already entered by a hold, so the release is not counted as a tap.
  const holdDigitRef = useRef<string | null>(null);
  const onUnlockRef = useRef(onUnlock);
  onUnlockRef.current = onUnlock;
  const shakeX = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shakeX.value }],
  }));

  // Clear any pending shake/success or hold-repeat delay on unmount so its
  // callback never calls setState after the screen is gone.
  useEffect(() => {
    return () => {
      if (pendingTimeoutRef.current !== null) {
        clearTimeout(pendingTimeoutRef.current);
        pendingTimeoutRef.current = null;
      }
      if (holdRepeatRef.current !== null) {
        clearTimeout(holdRepeatRef.current);
        holdRepeatRef.current = null;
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
    if (holdDigitRef.current !== null) {
      // A hold already entered this digit; the release must not add it again.
      holdDigitRef.current = null;
      return;
    }
    if (isCooldown || pendingTimeoutRef.current !== null) return;
    if (pin.length >= PIN_LENGTH) return;
    Haptics.selectionAsync();
    const next = `${pin}${digit}`;
    setPin(next);
    setError("");
    if (next.length === PIN_LENGTH) {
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
    const digits = value.replace(/\D/g, "").slice(0, PIN_LENGTH);
    setPin(digits);
    if (digits.length === PIN_LENGTH && pin.length < PIN_LENGTH) {
      void handleSubmit(digits);
    }
  };

  const handleSubmit = async (pinToVerify: string = pin) => {
    if (isCooldown) {
      logger.warn("Submit blocked by cooldown");
      return;
    }
    if (pendingTimeoutRef.current !== null) return;
    if (pinToVerify.length !== PIN_LENGTH) return;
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
    // Failure: if cooldown was triggered, the live cooldown message shows remainingSeconds
    const remaining = Math.max(0, MAX_ATTEMPTS - (attempts + 1));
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

  const clearHoldRepeat = () => {
    if (holdRepeatRef.current !== null) {
      clearTimeout(holdRepeatRef.current);
      holdRepeatRef.current = null;
    }
  };

  const appendSlideDigit = (digit: string) => {
    const next = `${slideDigitsRef.current}${digit}`.slice(0, PIN_LENGTH);
    slideDigitsRef.current = next;
    Haptics.selectionAsync();
    setPin(next);
    setError("");
    if (next.length === PIN_LENGTH) {
      slideDigitsRef.current = "";
      clearHoldRepeat();
      void handleSubmit(next);
    }
  };

  const scheduleHoldRepeat = (digit: string) => {
    clearHoldRepeat();
    holdRepeatRef.current = setTimeout(() => {
      holdRepeatRef.current = null;
      if (isCooldown || pendingTimeoutRef.current !== null) return;
      holdDigitRef.current = digit;
      appendSlideDigit(digit);
      if (slideDigitsRef.current.length > 0 && slideDigitsRef.current.length < PIN_LENGTH) {
        scheduleHoldRepeat(digit);
      }
    }, HOLD_REPEAT_DELAY_MS);
  };

  // Maps a touch point over the 3x4 numpad grid to a cell. The pad is laid out
  // as equal thirds and quarters, so the layout size is enough for hit testing.
  const getCell = (x: number, y: number) => {
    const { width, height } = padLayoutRef.current;
    if (width <= 0 || height <= 0) return null;
    const column = Math.max(0, Math.min(2, Math.floor(x / (width / 3))));
    const row = Math.max(0, Math.min(3, Math.floor(y / (height / 4))));
    return {
      key: `${row}-${column}`,
      digit: row < 3 ? String(row * 3 + column + 1) : column === 1 ? "0" : null,
    };
  };

  const trackSlidePoint = (x: number, y: number) => {
    if (isCooldown || pendingTimeoutRef.current !== null) return;
    const cell = getCell(x, y);
    if (!cell) return;
    if (slideLastCellRef.current === cell.key) return;
    slideLastCellRef.current = cell.key;
    setActiveKey(cell.digit);
    clearHoldRepeat();
    if (cell.digit === null) return;
    appendSlideDigit(cell.digit);
    scheduleHoldRepeat(cell.digit);
  };

  const beginSlide = (x: number, y: number) => {
    if (isCooldown || pendingTimeoutRef.current !== null) return;
    const cell = getCell(x, y);
    slideDigitsRef.current = pin;
    // A hold before the slide already entered the start digit; skip it once
    // instead of entering it twice. A hold on another key is not skipped.
    slideLastCellRef.current = cell && holdDigitRef.current === cell.digit ? cell.key : null;
    holdDigitRef.current = null;
    trackSlidePoint(x, y);
  };

  const endSlide = () => {
    slideLastCellRef.current = null;
    clearHoldRepeat();
    setActiveKey(null);
  };

  // Holding a key without sliding repeats it through the button path, since
  // the pan gesture only takes over after movement.
  const handleDigitPressIn = (digit: string) => {
    if (isCooldown || pendingTimeoutRef.current !== null) return;
    holdDigitRef.current = null;
    slideDigitsRef.current = pin;
    setActiveKey(digit);
    scheduleHoldRepeat(digit);
  };

  const handleDigitPressOut = () => {
    clearHoldRepeat();
    setActiveKey(null);
  };

  // Tap stays the primary, accessible path: the pan only activates after 8px
  // of movement, so a plain tap still reaches the numpad buttons.
  const pinPadGesture = Gesture.Pan()
    .minDistance(8)
    .shouldCancelWhenOutside(false)
    .runOnJS(true)
    .onBegin((event) => {
      slideStartRef.current = { x: event.x, y: event.y };
    })
    .onStart((event) => {
      beginSlide(slideStartRef.current.x, slideStartRef.current.y);
      trackSlidePoint(event.x, event.y);
    })
    .onUpdate((event) => {
      trackSlidePoint(event.x, event.y);
    })
    .onFinalize(() => {
      endSlide();
    });

  const isMessageError = isCooldown || !!error;
  const message = isCooldown
    ? t("cooldown_message", "Try again in {{seconds}}s").replace(
        "{{seconds}}",
        String(remainingSeconds),
      )
    : error ||
      (attempts > 0
        ? t("attempts_remaining", "{{count}} attempts left").replace(
            "{{count}}",
            String(Math.max(0, MAX_ATTEMPTS - attempts)),
          )
        : "");

  return (
    <View
      className="absolute inset-0 z-50 items-center justify-center bg-background px-6"
      accessibilityViewIsModal
      testID="app-lock-screen"
      style={{ paddingBottom: insets.bottom }}
    >
      <View className="w-full max-w-[320px] items-center">
        <View className="mb-6 h-[52px] w-[52px] items-center justify-center rounded-[14px] bg-primary/15">
          <Ionicons name="shield-checkmark-outline" size={28} color={primaryColor} />
        </View>

        {/* Dots group: the only visible PIN indicator. The input below is
            visually hidden and exists for hardware keyboards and autofill. */}
        <Pressable
          onPress={handleUsePinPress}
          accessibilityRole="button"
          accessibilityLabel={t("pin_digits_entered", {
            filled: pin.length,
            total: PIN_LENGTH,
          })}
        >
          <Animated.View
            style={[shakeStyle, { gap: dotGap }]}
            className="h-5 flex-row items-center justify-center"
          >
            {Array.from({ length: PIN_LENGTH }, (_, index) => {
              const isFilled = index < pin.length;
              return (
                <View
                  key={index}
                  className={cn(
                    "h-3.5 w-3.5 rounded-full border-[1.5px]",
                    error
                      ? isFilled
                        ? "border-destructive bg-destructive"
                        : "border-destructive"
                      : isFilled
                        ? "border-primary bg-primary"
                        : "border-muted-foreground",
                  )}
                />
              );
            })}
          </Animated.View>
        </Pressable>

        <Text
          variant="small"
          className={cn(
            "my-3.5 mb-2 min-h-5 text-center",
            isMessageError ? "font-medium text-destructive" : "text-muted-foreground",
          )}
          accessibilityLiveRegion="polite"
        >
          {message}
        </Text>

        <View
          className="w-full"
          onLayout={(event) => {
            padLayoutRef.current = {
              width: event.nativeEvent.layout.width,
              height: event.nativeEvent.layout.height,
            };
          }}
        >
          <GestureDetector gesture={pinPadGesture}>
            <View>
              <PinPad
                onDigit={appendDigit}
                onBackspace={handleBackspace}
                onBackspaceLongPress={handleBackspaceLongPress}
                onBiometrics={isBiometricAvailable ? handleBiometrics : undefined}
                isDisabled={isCooldown || isFeedbackPending}
                activeKey={activeKey}
                onDigitPressIn={handleDigitPressIn}
                onDigitPressOut={handleDigitPressOut}
                keyHeight={padKeyHeight}
              />
            </View>
          </GestureDetector>
        </View>

        <TextInput
          ref={inputRef}
          value={pin}
          onChangeText={handlePinChange}
          maxLength={PIN_LENGTH}
          keyboardType="number-pad"
          secureTextEntry
          textContentType="password"
          autoCorrect={false}
          autoComplete="off"
          editable={!isCooldown && !isFeedbackPending}
          accessibilityLabel="PIN input"
          accessibilityHint="Enter 4 digit PIN"
          style={{ position: "absolute", opacity: 0, width: 1, height: 1 }}
          onSubmitEditing={() => void handleSubmit()}
          returnKeyType="done"
        />
      </View>
    </View>
  );
};
