import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { z } from "zod";

const PIN_KEY = "app_pin_hash";
const COOLDOWN_KEY = "app_lock_cooldown";

export type CooldownState = { attempts: number; cooldownUntil: number | null };

const DEFAULT_COOLDOWN_STATE: CooldownState = { attempts: 0, cooldownUntil: null };

const pinSchema = z.string().regex(/^\d{4}$/, "PIN must be 4 digits");
const cooldownSchema = z.object({
  attempts: z.number().int().min(0),
  cooldownUntil: z.number().nullable(),
});

const hashPin = async (pin: string): Promise<string> => {
  return await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, pin);
};

export const setPin = async (pin: string): Promise<void> => {
  pinSchema.parse(pin);
  const hash = await hashPin(pin);
  await SecureStore.setItemAsync(PIN_KEY, hash);
};

export const hasPin = async (): Promise<boolean> => {
  const v = await SecureStore.getItemAsync(PIN_KEY);
  return v !== null;
};

export const verifyPin = async (input: string): Promise<boolean> => {
  pinSchema.parse(input);
  const stored = await SecureStore.getItemAsync(PIN_KEY);
  if (!stored) return false;
  const hashed = await hashPin(input);
  // constant-time compare to avoid timing leak
  if (hashed.length !== stored.length) return false;
  let diff = 0;
  for (let i = 0; i < hashed.length; i++) diff |= hashed.charCodeAt(i) ^ stored.charCodeAt(i);
  return diff === 0;
};

export const getCooldownState = async (): Promise<CooldownState> => {
  if (Platform.OS === "web") return { ...DEFAULT_COOLDOWN_STATE };
  try {
    const raw = await SecureStore.getItemAsync(COOLDOWN_KEY);
    if (!raw) return { ...DEFAULT_COOLDOWN_STATE };
    const parsed = cooldownSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return { ...DEFAULT_COOLDOWN_STATE };
    return parsed.data;
  } catch {
    return { ...DEFAULT_COOLDOWN_STATE };
  }
};

export const setCooldownState = async (state: CooldownState): Promise<void> => {
  if (Platform.OS === "web") return;
  try {
    const validated = cooldownSchema.parse(state);
    await SecureStore.setItemAsync(COOLDOWN_KEY, JSON.stringify(validated));
  } catch {
    // Ignore SecureStore unavailability / write failures
  }
};

export const clearCooldownState = async (): Promise<void> => {
  if (Platform.OS === "web") return;
  try {
    await SecureStore.deleteItemAsync(COOLDOWN_KEY);
  } catch {
    // Ignore SecureStore unavailability / delete failures
  }
};

export const deletePin = async (): Promise<void> => {
  await SecureStore.deleteItemAsync(PIN_KEY);
  await clearCooldownState();
};
