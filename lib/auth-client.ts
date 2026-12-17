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

// The scheme is read from app.json (expo.scheme) so the deep-link
// callback the Expo plugin opens always matches the registered one.
const rawScheme = Constants.expoConfig?.scheme;
const appScheme = (Array.isArray(rawScheme) ? rawScheme[0] : rawScheme) ?? "spendsense";

/**
 * SecureStore prefix the Expo auth plugin uses for its origin-independent
 * cookie jar. The plugin derives `${prefix}_cookie` (session cookies for
 * every server) and `${prefix}_session_data` (cached session response)
 * from it; keep the derivation here so a prefix change cannot leave the
 * purge in `changeCloudServer` pointing at stale keys.
 */
export const CLOUD_AUTH_STORAGE_PREFIX = "spendsense_cloud";

/**
 * Deletes the shared auth cookie jar and cached session from SecureStore.
 *
 * The Expo plugin stores one cookie jar for ALL origins and injects it
 * into every request, so after a failed sign-out the old server's session
 * cookie would otherwise travel to the next origin. Only used on that
 * failure path; a successful sign-out already clears the entries.
 */
export const clearCloudAuthStorage = async (): Promise<void> => {
  await SecureStore.deleteItemAsync(`${CLOUD_AUTH_STORAGE_PREFIX}_cookie`);
  await SecureStore.deleteItemAsync(`${CLOUD_AUTH_STORAGE_PREFIX}_session_data`);
};

const createCloudAuthClient = (baseURL: string) =>
  createAuthClient({
    baseURL,
    plugins: [
      expoClient({
        scheme: appScheme,
        storagePrefix: CLOUD_AUTH_STORAGE_PREFIX,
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
 * when the origin actually changes. The SecureStore cookie jar
 * (`spendsense_cloud`) is shared across origins, so switching servers
 * signs out of the old one first and, if that sign-out fails, explicitly
 * purges the jar (see `changeCloudServer`): isolation is best effort,
 * not a hard guarantee.
 */
let cachedAuthClient: { url: string; client: CloudAuthClient } | null = null;

/**
 * Returns the Better Auth client for the currently configured server.
 * Throws when no server URL is configured: callers must gate on
 * `getServerUrl()` and render setup UI instead.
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
