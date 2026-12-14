import * as Haptics from "expo-haptics";
import * as LocalAuthentication from "expo-local-authentication";
import { useCallback, useEffect, useState } from "react";
import { createLogger } from "@/lib/logger";
import {
  clearCooldownState,
  getCooldownState,
  setCooldownState,
  verifyPin,
} from "@/services/secure-pin.service";

const logger = createLogger("AppLock");

const MAX_ATTEMPTS = 5;
const COOLDOWN_DURATION_MS = 30_000;

export const useAppLock = () => {
  const [isLocked, setIsLocked] = useState(true);
  const [attempts, setAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [isBiometricAvailable, setIsBiometricAvailable] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [bioResult, cooldownResult] = await Promise.allSettled([
          (async () => {
            const hasHw = await LocalAuthentication.hasHardwareAsync();
            const enrolled = await LocalAuthentication.isEnrolledAsync();
            return hasHw && enrolled;
          })(),
          getCooldownState(),
        ]);

        if (!mounted) return;

        if (bioResult.status === "fulfilled") {
          setIsBiometricAvailable(bioResult.value);
        } else {
          logger.warn("Failed to check biometric availability", {
            err: bioResult.reason,
            cause: bioResult.reason,
          });
        }

        if (cooldownResult.status === "fulfilled") {
          const stored = cooldownResult.value;
          const now = Date.now();
          if (stored.cooldownUntil !== null) {
            if (stored.cooldownUntil <= now) {
              setAttempts(0);
              setCooldownUntil(null);
              setRemainingSeconds(0);
              void clearCooldownState();
            } else {
              setAttempts(stored.attempts);
              setCooldownUntil(stored.cooldownUntil);
              setRemainingSeconds(Math.max(1, Math.ceil((stored.cooldownUntil - now) / 1000)));
            }
          } else {
            setAttempts(stored.attempts);
            setCooldownUntil(null);
            setRemainingSeconds(0);
          }
        }
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (cooldownUntil === null) {
      setRemainingSeconds(0);
      return;
    }

    const updateRemaining = () => {
      const diff = cooldownUntil - Date.now();
      if (diff <= 0) {
        setAttempts(0);
        setCooldownUntil(null);
        setRemainingSeconds(0);
        void clearCooldownState();
        return false;
      }
      setRemainingSeconds(Math.ceil(diff / 1000));
      return true;
    };

    if (!updateRemaining()) return;

    const id = setInterval(() => {
      if (!updateRemaining()) {
        clearInterval(id);
      }
    }, 1000);

    return () => clearInterval(id);
  }, [cooldownUntil]);

  const isCooldown = cooldownUntil !== null && remainingSeconds > 0;

  const authenticateWithBiometrics = useCallback(async (): Promise<boolean> => {
    if (cooldownUntil !== null && Date.now() < cooldownUntil) {
      logger.warn("Biometric authentication blocked by cooldown");
      return false;
    }
    try {
      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: "Unlock SpendSense",
      });
      if (res.success) {
        setIsLocked(false);
        setAttempts(0);
        setCooldownUntil(null);
        setRemainingSeconds(0);
        await clearCooldownState();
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
  }, [cooldownUntil]);

  const verifyPinAndUnlock = useCallback(
    async (pin: string): Promise<boolean> => {
      const now = Date.now();
      if (cooldownUntil !== null && now < cooldownUntil) {
        logger.warn("Verify PIN blocked by cooldown");
        return false;
      }
      const baseAttempts = cooldownUntil !== null && now >= cooldownUntil ? 0 : attempts;
      if (cooldownUntil !== null && now >= cooldownUntil) {
        setAttempts(0);
        setCooldownUntil(null);
        setRemainingSeconds(0);
        await clearCooldownState();
      }
      try {
        const ok = await verifyPin(pin);
        if (ok) {
          setIsLocked(false);
          setAttempts(0);
          setCooldownUntil(null);
          setRemainingSeconds(0);
          await clearCooldownState();
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          return true;
        }
        const next = baseAttempts + 1;
        setAttempts(next);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        if (next >= MAX_ATTEMPTS) {
          const until = Date.now() + COOLDOWN_DURATION_MS;
          logger.warn("Too many PIN attempts — cooldown triggered");
          setCooldownUntil(until);
          setRemainingSeconds(Math.ceil(COOLDOWN_DURATION_MS / 1000));
          await setCooldownState({ attempts: next, cooldownUntil: until });
        } else {
          logger.warn("Invalid PIN attempt", { attempts: next });
          await setCooldownState({ attempts: next, cooldownUntil: null });
        }
        return false;
      } catch (err) {
        logger.error("Failed to verify PIN", { err, cause: err });
        return false;
      }
    },
    [attempts, cooldownUntil],
  );

  const resetAttempts = useCallback(() => {
    setAttempts(0);
    setCooldownUntil(null);
    setRemainingSeconds(0);
    void clearCooldownState();
  }, []);

  return {
    isLocked,
    setIsLocked,
    attempts,
    cooldownUntil,
    isCooldown,
    remainingSeconds,
    isLoading,
    isBiometricAvailable,
    authenticateWithBiometrics,
    verifyPinAndUnlock,
    resetAttempts,
  };
};
