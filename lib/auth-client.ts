import { expoClient } from "@better-auth/expo/client";
import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { createAuthClient } from "better-auth/react";

/**
 * Backend origin for the cloud API. Production builds must set
 * EXPO_PUBLIC_CLOUD_API_URL (see eas.json / EAS secrets). In dev the
 * default follows the host the Metro server itself is reachable
 * from: Android emulators reach the host machine at 10.0.2.2, while
 * iOS simulators and Expo web share the host's localhost.
 */
const envApiUrl = process.env.EXPO_PUBLIC_CLOUD_API_URL?.trim().replace(/\/+$/, "");
export const CLOUD_API_URL =
  envApiUrl ||
  (__DEV__ ? (Platform.OS === "android" ? "http://10.0.2.2:3000" : "http://localhost:3000") : "");

// Production builds without EXPO_PUBLIC_CLOUD_API_URL have no backend
// to talk to; UI must offer a disabled sign-in instead of failing at
// request time. Dev always has the Metro-host default above.
export const isCloudConfigured = Boolean(CLOUD_API_URL);

// The scheme is read from app.json (expo.scheme) so the deep-link
// callback the Expo plugin opens always matches the registered one.
const rawScheme = Constants.expoConfig?.scheme;
const appScheme = (Array.isArray(rawScheme) ? rawScheme[0] : rawScheme) ?? "spendsense";

export const authClient = createAuthClient({
  baseURL: CLOUD_API_URL,
  plugins: [
    expoClient({
      scheme: appScheme,
      storagePrefix: "spendsense_cloud",
      storage: SecureStore,
    }),
  ],
});
