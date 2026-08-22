import * as Haptics from "expo-haptics";
import * as LocalAuthentication from "expo-local-authentication";
import { useCallback, useEffect, useState } from "react";
import { createLogger } from "@/lib/logger";
import { hasPin, verifyPin } from "@/services/secure-pin";

const logger = createLogger("AppLock");

export const useAppLock = () => {
  const [isLocked, setIsLocked] = useState(true);
  const [attempts, setAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null);
  const [isBiometricAvailable, setIsBiometricAvailable] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const hasHw = await LocalAuthentication.hasHardwareAsync();
        const enrolled = await LocalAuthentication.isEnrolledAsync();
        setIsBiometricAvailable(hasHw && enrolled);
      } catch (err) {
        logger.warn("Failed to check biometric availability", { err, cause: err });
      }
    })();
  }, []);

  const isCooldown = cooldownUntil !== null && Date.now() < cooldownUntil;

  const authenticateWithBiometrics = useCallback(async (): Promise<boolean> => {
    try {
      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: "Unlock SpendSense",
      });
      if (res.success) {
        setIsLocked(false);
        setAttempts(0);
        setCooldownUntil(null);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        return true;
      }
      if (res.error) {
        logger.warn("Biometric authentication failed", { error: res.error });
      }
      return false;
    } catch (err) {
      logger.error("Biometric authentication error", { err, cause: err });
      return false;
    }
  }, []);

  const verifyPinAndUnlock = useCallback(
    async (pin: string): Promise<boolean> => {
      if (isCooldown) {
        logger.warn("Verify PIN blocked by cooldown");
        return false;
      }
      try {
        const ok = await verifyPin(pin);
        if (ok) {
          setIsLocked(false);
          setAttempts(0);
          setCooldownUntil(null);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          return true;
        }
        const next = attempts + 1;
        setAttempts(next);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        if (next >= 5) {
          logger.warn("Too many PIN attempts — cooldown triggered");
          setCooldownUntil(Date.now() + 30_000);
        } else {
          logger.warn("Invalid PIN attempt", { attempts: next });
        }
        return false;
      } catch (err) {
        logger.error("Failed to verify PIN", { err, cause: err });
        return false;
      }
    },
    [attempts, isCooldown],
  );

  const resetAttempts = useCallback(() => {
    setAttempts(0);
    setCooldownUntil(null);
  }, []);

  return {
    isLocked,
    setIsLocked,
    attempts,
    cooldownUntil,
    isCooldown,
    isBiometricAvailable,
    authenticateWithBiometrics,
    verifyPinAndUnlock,
    resetAttempts,
  };
};
