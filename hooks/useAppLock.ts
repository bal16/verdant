import * as Haptics from "expo-haptics";
import * as LocalAuthentication from "expo-local-authentication";
import { useCallback, useEffect, useState } from "react";
import { hasPin, verifyPin } from "@/services/secure-pin";

export const useAppLock = () => {
  const [isLocked, setIsLocked] = useState(true);
  const [attempts, setAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null);
  const [isBiometricAvailable, setIsBiometricAvailable] = useState(false);

  useEffect(() => {
    (async () => {
      const hasHw = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      setIsBiometricAvailable(hasHw && enrolled);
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
      return false;
    } catch {
      return false;
    }
  }, []);

  const verifyPinAndUnlock = useCallback(
    async (pin: string): Promise<boolean> => {
      if (isCooldown) return false;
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
      if (next >= 5) setCooldownUntil(Date.now() + 30_000);
      return false;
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
