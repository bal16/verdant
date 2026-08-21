import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { z } from "zod";

const PIN_KEY = "@app_pin_hash";
const pinSchema = z.string().regex(/^\d{4}$/, "PIN must be 4 digits");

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

export const deletePin = async (): Promise<void> => {
  await SecureStore.deleteItemAsync(PIN_KEY);
};
