import { useCallback, useEffect, useRef } from "react";
import { AppState, Platform, type AppStateStatus } from "react-native";
import { createLogger } from "@/lib/logger";
import { hasPin } from "@/services/secure-pin.service";
import { CloudSyncError, runCloudSync } from "@/services/sync-cloud.service";
import { useCloudSyncStore } from "@/store/useCloudSyncStore";
import { useSettingsStore } from "@/store/useSettingsStore";

const logger = createLogger("CloudSyncOnForeground");

/**
 * Automatic cloud sync trigger: once on cold start and on every
 * `background → active` transition.
 *
 * Lock guarantee (when the app lock is enabled): an attempt parks
 * in `pendingRef` until BOTH stores have hydrated and the gate
 * reports resolved+unlocked, and it re-verifies that gate state
 * after an async PIN-existence probe (fail-closed on probe error)
 * before calling `runCloudSync`. The gate clears `resolved`
 * synchronously on backgrounding, so this re-check is independent
 * of AppState listener registration order — a stale
 * resolved+unlocked mirror can never be acted on across a
 * foreground transition. Enabled-but-no-PIN proceeds: no lock can
 * engage. With the lock disabled, settings hydration alone gates
 * the attempt. Adoption/identity failures also park the attempt:
 * resolving those is an explicit user dialog (Task 10), not
 * something a foreground trigger may retry blindly. All hooks run
 * unconditionally on every platform; web simply never syncs (the
 * web dashboard has its own session).
 */
export function useCloudSyncOnForeground() {
  const cloudUserId = useCloudSyncStore((state) => state.cloudUserId);
  const cloudHasHydrated = useCloudSyncStore((state) => state._hasHydrated);
  const settingsHasHydrated = useSettingsStore((state) => state._hasHydrated);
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
    if (!cloud._hasHydrated || !cloud.serverUrl || !cloud.cloudUserId || cloud.adoptionPending) {
      return;
    }
    // Settings hydration gates every attempt, lock or not: before
    // hydration `isAppLockEnabled` reads its default false, so
    // proceeding here could skip a lock that is about to appear.
    let settings = useSettingsStore.getState();
    if (!settings._hasHydrated) {
      pendingRef.current = true;
      return;
    }
    if (settings.isAppLockEnabled) {
      if (!settings._isAppLockResolved || settings.isAppLocked) {
        pendingRef.current = true;
        return;
      }
      // Async dual-check: the gate clears `resolved` synchronously
      // on backgrounding, possibly while this probe is in flight.
      // PIN existence alone never blocks — only the gate state
      // re-read after the probe decides, and probe failure fails
      // closed (treated as a PIN existing).
      const exists = await hasPin().catch(() => true);
      if (exists) {
        settings = useSettingsStore.getState();
        if (!settings._hasHydrated || !settings._isAppLockResolved || settings.isAppLocked) {
          pendingRef.current = true;
          return;
        }
      }
      // No PIN stored: the gate disables the lock itself, so no
      // lock can engage between here and runCloudSync.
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

  // Unlock flush: an attempt parked on settings hydration, on the
  // lock gate, or on adoption/identity runs as soon as the gate
  // resolves to unlocked (settings hydration itself is a trigger,
  // since a hydration-parked attempt must not wait for a lock
  // transition that may never come when the lock is disabled).
  useEffect(() => {
    if (Platform.OS === "web") {
      return;
    }
    if (settingsHasHydrated && isAppLockResolved && !isAppLocked && pendingRef.current) {
      void attemptSync();
    }
  }, [settingsHasHydrated, isAppLockResolved, isAppLocked, attemptSync]);
}
