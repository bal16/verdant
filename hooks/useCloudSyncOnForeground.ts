import { useCallback, useEffect, useRef } from "react";
import { AppState, Platform, type AppStateStatus } from "react-native";
import { createLogger } from "@/lib/logger";
import { CloudSyncError, runCloudSync } from "@/services/sync-cloud.service";
import { useCloudSyncStore } from "@/store/useCloudSyncStore";
import { useSettingsStore } from "@/store/useSettingsStore";

const logger = createLogger("CloudSyncOnForeground");

/**
 * Automatic cloud sync trigger: once on cold start and on every
 * `background → active` transition. Sync must never run before the
 * app-lock gate has resolved and unlocked (when the lock is
 * enabled), so a blocked attempt parks in `pendingRef` until the
 * gate reports resolved+unlocked. Adoption/identity failures also
 * park the attempt: resolving those is an explicit user dialog
 * (Task 10), not something a foreground trigger may retry blindly.
 * All hooks run unconditionally on every platform; web simply
 * never syncs (the web dashboard has its own session).
 */
export function useCloudSyncOnForeground() {
  const cloudUserId = useCloudSyncStore((state) => state.cloudUserId);
  const cloudHasHydrated = useCloudSyncStore((state) => state._hasHydrated);
  const isAppLockResolved = useSettingsStore((state) => state._isAppLockResolved);
  const isAppLocked = useSettingsStore((state) => state.isAppLocked);
  const pendingRef = useRef(false);
  const ranColdForRef = useRef<string | null>(null);
  const prevAppStateRef = useRef<AppStateStatus>(AppState.currentState);

  const attemptSync = useCallback(async (reason: "foreground" = "foreground") => {
    if (Platform.OS === "web") {
      return;
    }
    // Fresh reads via getState: the callback is memoized with no
    // deps, and a closure over render values could act on a stale
    // identity/lock snapshot from an earlier render.
    const cloud = useCloudSyncStore.getState();
    if (!cloud._hasHydrated || !cloud.cloudUserId || cloud.adoptionPending) {
      return;
    }
    const settings = useSettingsStore.getState();
    if (settings.isAppLockEnabled && (!settings._isAppLockResolved || settings.isAppLocked)) {
      pendingRef.current = true;
      return;
    }
    pendingRef.current = false;
    try {
      await runCloudSync(reason);
    } catch (err) {
      if (err instanceof CloudSyncError && err.code === "sync-in-progress") {
        // Another sync (e.g. a manual tap) is already running and
        // covers this trigger — not a failure to surface.
        return;
      }
      if (
        err instanceof CloudSyncError &&
        (err.code === "adoption-pending" || err.code === "identity-mismatch")
      ) {
        pendingRef.current = true;
        return;
      }
      // Fixed string only: runCloudSync already logged the
      // machine-readable code; the error object's content must not
      // reach logs (it can carry request/identity detail).
      logger.warn("Cloud sync on foreground failed");
    }
  }, []);

  // Cold start: one attempt per signed-in identity, once the cloud
  // store has hydrated. Marked before awaiting so re-renders (or a
  // lock-blocked attempt that parks as pending) cannot double-fire.
  useEffect(() => {
    if (Platform.OS === "web") {
      return;
    }
    if (!cloudHasHydrated || !cloudUserId) {
      return;
    }
    if (ranColdForRef.current === cloudUserId) {
      return;
    }
    ranColdForRef.current = cloudUserId;
    void attemptSync();
  }, [cloudHasHydrated, cloudUserId, attemptSync]);

  // Foreground transitions only: `inactive → active` also fires for
  // OS dialogs (permission prompts, biometric sheets) and must not
  // trigger a sync, mirroring the app-lock gate's own guard.
  useEffect(() => {
    if (Platform.OS === "web") {
      return;
    }
    const subscription = AppState.addEventListener("change", (next) => {
      const prev = prevAppStateRef.current;
      prevAppStateRef.current = next;
      if (prev === "background" && next === "active") {
        void attemptSync();
      }
    });
    return () => subscription.remove();
  }, [attemptSync]);

  // Unlock flush: an attempt parked while locked (or adopting) runs
  // as soon as the gate resolves to unlocked.
  useEffect(() => {
    if (Platform.OS === "web") {
      return;
    }
    if (isAppLockResolved && !isAppLocked && pendingRef.current) {
      void attemptSync();
    }
  }, [isAppLockResolved, isAppLocked, attemptSync]);
}
