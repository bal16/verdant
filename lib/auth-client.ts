import { expoClient } from "@better-auth/expo/client";
import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";
import { createAuthClient } from "better-auth/react";
import { useCloudSyncStore } from "@/store/useCloudSyncStore";

/**
 * The cloud server origin is a runtime, device-level setting (entered in
 * Settings and persisted in the cloud sync store), not a build-time env
 * value: there is no baked-in official default. Everything that talks to
 * the cloud reads it through `getServerUrl` / `getAuthClient`.
 */
export const getServerUrl = (): string | null => useCloudSyncStore.getState().serverUrl;

export const isCloudConfigured = (): boolean => Boolean(getServerUrl());

// The scheme is read from app.json (expo.scheme) so the deep-link
// callback the Expo plugin opens always matches the registered one.
const rawScheme = Constants.expoConfig?.scheme;
const appScheme = (Array.isArray(rawScheme) ? rawScheme[0] : rawScheme) ?? "spendsense";

const createCloudAuthClient = (baseURL: string) =>
  createAuthClient({
    baseURL,
    plugins: [
      expoClient({
        scheme: appScheme,
        storagePrefix: "spendsense_cloud",
        storage: SecureStore,
      }),
    ],
  });

export type CloudAuthClient = ReturnType<typeof createCloudAuthClient>;

/**
 * WHY lazy + cached instead of one module-level client: the server URL can
 * change at runtime (Settings), while `createAuthClient` must not run on
 * every render - Better Auth's `useSession` hook is bound to its client
 * instance, and a fresh client each render would reset the hook's store.
 * The cache keeps exactly one stable client per origin and only rebuilds
 * when the origin actually changes; switching origins signs out first
 * (see `changeCloudServer`), so the shared SecureStore cookie jar
 * (`spendsense_cloud`) never carries a session across servers.
 */
let cachedAuthClient: { url: string; client: CloudAuthClient } | null = null;

/**
 * Returns the Better Auth client for the currently configured server.
 * Throws when no server URL is configured: callers must gate on
 * `getServerUrl()` / `isCloudConfigured()` and render setup UI instead.
 */
export const getAuthClient = (): CloudAuthClient => {
  const serverUrl = getServerUrl();
  if (!serverUrl) {
    throw new Error("Cloud server URL is not configured");
  }
  if (!cachedAuthClient || cachedAuthClient.url !== serverUrl) {
    cachedAuthClient = { url: serverUrl, client: createCloudAuthClient(serverUrl) };
  }
  return cachedAuthClient.client;
};
