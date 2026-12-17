import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/**
 * Cloud sync client state, persisted across launches except the
 * transient sync-in-flight flags. `cloudUserId` is the identity
 * marker for the identity-switch guard: it records which account
 * the local database belongs to (the local schema itself has no
 * owner column and gains none for cloud v1). `adoptionPending`
 * means the user signed in but has not yet confirmed uploading
 * their pre-existing local data, so automatic sync stays blocked.
 * `deviceId` is install-scoped (generated once) and deliberately
 * survives resetSyncState, which only clears account-bound state.
 * `serverUrl` is device-level too (like `deviceId`): it names the
 * cloud server this device talks to and survives resets; a server
 * change explicitly overwrites it after sign-out.
 */
interface CloudSyncState {
  cloudUserId: string | null;
  cursorRevision: number;
  pushWatermarkISO: string | null;
  lastSyncedAtISO: string | null;
  adoptionPending: boolean;
  deviceId: string | null;
  serverUrl: string | null;
  _hasHydrated: boolean;
  isSyncing: boolean;
  lastError: string | null;
  setCloudUserId: (userId: string | null) => void;
  setDeviceId: (deviceId: string) => void;
  setServerUrl: (url: string | null) => void;
  advanceCursor: (revision: number) => void;
  setPushWatermark: (watermarkISO: string | null) => void;
  setLastSyncedAt: (lastSyncedAtISO: string | null) => void;
  setAdoptionPending: (pending: boolean) => void;
  prepareFirstSync: () => void;
  setSyncingState: (patch: { isSyncing?: boolean; lastError?: string | null }) => void;
  setHasHydrated: (v: boolean) => void;
  resetSyncState: () => void;
}

export const useCloudSyncStore = create<CloudSyncState>()(
  persist(
    (set) => ({
      cloudUserId: null,
      cursorRevision: 0,
      pushWatermarkISO: null,
      lastSyncedAtISO: null,
      adoptionPending: false,
      deviceId: null,
      serverUrl: null,
      _hasHydrated: false,
      isSyncing: false,
      lastError: null,
      setCloudUserId: (userId) => set({ cloudUserId: userId }),
      setDeviceId: (deviceId) => set({ deviceId }),
      setServerUrl: (url) => set({ serverUrl: url }),
      // Cursor only ever moves forward; a stale page can never rewind it.
      advanceCursor: (revision) =>
        set((state) => ({ cursorRevision: Math.max(state.cursorRevision, revision) })),
      setPushWatermark: (watermarkISO) => set({ pushWatermarkISO: watermarkISO }),
      setLastSyncedAt: (lastSyncedAtISO) => set({ lastSyncedAtISO }),
      setAdoptionPending: (pending) => set({ adoptionPending: pending }),
      // Fresh account binding (adoption or identity switch): pull from
      // revision 0 and push every local row (null watermark). The
      // identity marker and install-scoped deviceId are kept - the
      // caller owns the marker and deviceId must survive resets.
      prepareFirstSync: () =>
        set({
          cursorRevision: 0,
          pushWatermarkISO: null,
          lastSyncedAtISO: null,
          lastError: null,
        }),
      setSyncingState: (patch) => set(patch),
      setHasHydrated: (v) => set({ _hasHydrated: v }),
      resetSyncState: () =>
        set((state) => ({
          cloudUserId: null,
          cursorRevision: 0,
          pushWatermarkISO: null,
          lastSyncedAtISO: null,
          adoptionPending: false,
          isSyncing: false,
          lastError: null,
          // Device-level settings are not account-bound: keep them.
          deviceId: state.deviceId,
          serverUrl: state.serverUrl,
        })),
    }),
    {
      name: "cloud-sync-state",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        cloudUserId: state.cloudUserId,
        cursorRevision: state.cursorRevision,
        pushWatermarkISO: state.pushWatermarkISO,
        lastSyncedAtISO: state.lastSyncedAtISO,
        adoptionPending: state.adoptionPending,
        deviceId: state.deviceId,
        serverUrl: state.serverUrl,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    },
  ),
);
