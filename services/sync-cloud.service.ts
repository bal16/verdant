import * as Crypto from "expo-crypto";
import { count, inArray } from "drizzle-orm";
import { z } from "zod";
import { clearCloudAuthStorage, getAuthClient, getServerUrl } from "@/lib/auth-client";
import { collectPushChangesSince } from "@/lib/cloud-sync-changes";
import { EventBus } from "@/lib/event-bus";
import { createLogger } from "@/lib/logger";
import { db } from "@/db/client";
import { Budgets, Categories, Tombstones, Transactions, Wallets } from "@/db/schema";
import { useCloudSyncStore } from "@/store/useCloudSyncStore";
import { useSettingsStore } from "@/store/useSettingsStore";
import { exportSyncDataJSON } from "./sync-file.adapter";
import { getSyncExportData, importSyncData, syncPayloadSchema } from "./sync.module";

const logger = createLogger("SyncCloudService");

export interface CloudUser {
  id: string;
  email: string;
  name: string;
}

export interface LocalDataCounts {
  wallets: number;
  transactions: number;
  budgets: number;
  categories: number;
}

/**
 * Starts the Google OAuth flow through the Expo plugin: the system
 * browser handles authorization, the server callback lands back via
 * the app scheme deep link, and the plugin stores the session cookie
 * in SecureStore. Relative callback URLs are converted to deep
 * links by the plugin; the error callback returns to Settings where
 * the card surfaces the machine-readable error code.
 */
export const signInWithGoogle = async (): Promise<void> => {
  const { error } = await getAuthClient().signIn.social({
    provider: "google",
    callbackURL: "/dashboard",
    errorCallbackURL: "/settings",
  });
  if (error) {
    throw error;
  }
};

export const signOutCloud = async (): Promise<void> => {
  const { error } = await getAuthClient().signOut();
  if (error) {
    throw error;
  }
};

export const getCurrentCloudUser = async (): Promise<CloudUser | null> => {
  const { data, error } = await getAuthClient()
    .getSession()
    .catch(() => {
      throw new CloudSyncError("request-failed");
    });
  if (data?.user) {
    return { id: data.user.id, email: data.user.email, name: data.user.name };
  }
  // Genuinely signed out: get-session answers 200/null without a
  // session cookie (verified in better-auth 1.7.30 session route);
  // 401 is the other explicit unauthenticated answer.
  if (!error || error.status === 401) {
    return null;
  }
  // Transport or server failure must never look like signed-out:
  // callers would silently stop syncing instead of surfacing it.
  throw new CloudSyncError("request-failed");
};

/** Short timeout for the health probe: an unreachable host must fail fast. */
const HEALTH_CHECK_TIMEOUT_MS = 5000;

/**
 * AbortSignal.timeout is not guaranteed in Hermes, so feature-detect
 * it and fall back to a manual AbortController + timer on RN.
 */
const createTimeoutSignal = (timeoutMs: number): { signal: AbortSignal; dispose: () => void } => {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    return { signal: AbortSignal.timeout(timeoutMs), dispose: () => {} };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return { signal: controller.signal, dispose: () => clearTimeout(timer) };
};

/**
 * Probes `GET {origin}/api/health` before an origin is saved. Returns
 * true only for an ok JSON body with `status: "ok"`; any transport
 * error, timeout, non-ok response or other body is a plain false. The
 * body is never logged (it can carry server internals).
 */
export const verifyServerUrl = async (origin: string): Promise<boolean> => {
  const { signal, dispose } = createTimeoutSignal(HEALTH_CHECK_TIMEOUT_MS);
  try {
    const response = await fetch(`${origin}/api/health`, { method: "GET", signal });
    if (!response.ok) {
      return false;
    }
    const body: unknown = await response.json();
    return (
      typeof body === "object" && body !== null && (body as { status?: unknown }).status === "ok"
    );
  } catch {
    return false;
  } finally {
    dispose();
  }
};

/**
 * Switches the cloud server origin. The session cookie belongs to the
 * OLD server, so it is signed out first (best effort: a failure never
 * blocks the switch). The Expo plugin keeps ONE origin-independent
 * cookie jar, so when sign-out fails the jar and cached session are
 * deleted explicitly before the origin changes - otherwise the old
 * server's cookie would be injected into requests to the new one.
 * Failures are logged as fixed strings only (no cookie values or error
 * details). Account-bound sync state is then reset - marker, cursor,
 * watermark, adoptionPending - but local financial tables are
 * deliberately untouched: the existing adoption/identity dialogs
 * handle the next login against the new server. The new origin is
 * saved last so every step above still talks to the old server.
 */
export const changeCloudServer = async (nextOrigin: string): Promise<void> => {
  if (getServerUrl()) {
    try {
      const user = await getCurrentCloudUser();
      if (user) {
        await signOutCloud();
      }
    } catch {
      logger.warn("Cloud server change sign-out failed");
      await clearCloudAuthStorage().catch(() => {
        logger.warn("Cloud auth storage purge failed");
      });
    }
  }
  const store = useCloudSyncStore.getState();
  store.resetSyncState();
  store.setCloudUserId(null);
  store.setAdoptionPending(false);
  store.prepareFirstSync();
  store.setServerUrl(nextOrigin);
};

/** Row counts of local financial tables, for the adoption dialog. */
export const getLocalDataCounts = (): LocalDataCounts => ({
  wallets: db.select({ value: count() }).from(Wallets).all()[0]?.value ?? 0,
  transactions: db.select({ value: count() }).from(Transactions).all()[0]?.value ?? 0,
  budgets: db.select({ value: count() }).from(Budgets).all()[0]?.value ?? 0,
  categories: db.select({ value: count() }).from(Categories).all()[0]?.value ?? 0,
});

export const hasLocalFinancialData = (): boolean => {
  const counts = getLocalDataCounts();
  return (
    counts.wallets > 0 || counts.transactions > 0 || counts.budgets > 0 || counts.categories > 0
  );
};

export type CloudSyncErrorCode =
  | "not-signed-in"
  | "adoption-pending"
  | "identity-mismatch"
  | "sync-in-progress"
  | "request-failed";

/**
 * Machine-readable sync failure. The message is deliberately just
 * the code: server error bodies and payload content must never be
 * echoed into logs or UI alerts, so callers map the code to a
 * generic i18n failure string instead.
 */
export class CloudSyncError extends Error {
  readonly code: CloudSyncErrorCode;

  constructor(code: CloudSyncErrorCode) {
    super(code);
    this.name = "CloudSyncError";
    this.code = code;
  }
}

const pullResponseSchema = z.object({
  headRevision: z.number(),
  nextCursor: z.number(),
  hasMore: z.boolean(),
  changes: syncPayloadSchema,
});

const pushResponseSchema = z.object({
  revision: z.number(),
  applied: z.number(),
  skipped: z.number(),
});

type SyncPayloadCounts = {
  tombstones: unknown[];
  categories: unknown[];
  wallets: unknown[];
  budgets: unknown[];
  transactions: unknown[];
};

const countSyncRows = (payload: SyncPayloadCounts): number =>
  payload.tombstones.length +
  payload.categories.length +
  payload.wallets.length +
  payload.budgets.length +
  payload.transactions.length;

/**
 * Authenticated request to the cloud sync API. WHY not the Better
 * Auth client's `$fetch`: that client's base URL is
 * `<origin>/api/auth` (better-auth dist/client/config.mjs), so an
 * `$fetch('/api/sync/pull')` resolves to `/api/auth/api/sync/pull`
 * and 404s (verified live on device). Instead we use the Expo
 * plugin's documented manual path: `authClient.getCookie()` returns
 * the SecureStore cookie string (@better-auth/expo 1.7.30
 * dist/client.d.ts exposes it), which we attach to a plain fetch
 * against the configured origin. Any transport or HTTP failure
 * becomes a generic `request-failed`; the server's error body is
 * never surfaced.
 */
const cloudFetch = async <T>(
  path: string,
  init?: { method?: "GET" | "POST"; body?: unknown },
): Promise<T> => {
  const origin = getServerUrl();
  if (!origin) {
    throw new CloudSyncError("not-signed-in");
  }
  try {
    const cookie = await getAuthClient().getCookie();
    const response = await fetch(`${origin}${path}`, {
      method: init?.method ?? "GET",
      headers: {
        ...(cookie ? { cookie } : {}),
        ...(init?.body ? { "content-type": "application/json" } : {}),
      },
      body: init?.body ? JSON.stringify(init.body) : undefined,
    });
    if (!response.ok) {
      throw new CloudSyncError("request-failed");
    }
    return (await response.json()) as T;
  } catch (err) {
    if (err instanceof CloudSyncError) {
      throw err;
    }
    throw new CloudSyncError("request-failed");
  }
};

const parseCloudResponse = <T>(schema: z.ZodType<T>, data: unknown): T => {
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    throw new CloudSyncError("request-failed");
  }
  return parsed.data;
};

const ensureDeviceId = (): string => {
  const existing = useCloudSyncStore.getState().deviceId;
  if (existing) {
    return existing;
  }
  const deviceId = Crypto.randomUUID();
  useCloudSyncStore.getState().setDeviceId(deviceId);
  return deviceId;
};

// Upper bound on pull pages per cycle (500 rows each): a pathological
// server must not keep one sync looping forever, and anything beyond
// the bound simply waits for the next cycle.
const MAX_PULL_PAGES = 200;
const PULL_PAGE_LIMIT = 500;

/**
 * Drains every pull page since the stored cursor. A page's cursor is
 * advanced only AFTER its rows were applied locally (or the page was
 * empty), so a failure mid-cycle never skips unapplied server data.
 * The no-progress break covers the server's exhaustion pages, which
 * legitimately return `hasMore: true` with `nextCursor` unchanged
 * while a concurrent push churns: retrying the same cursor later is
 * the correct response, not another spin.
 *
 * `truncated` is true only when the page bound is hit with
 * `hasMore` still true (falling out of the loop without a break):
 * the caller must not claim a fully-synced timestamp for a cycle
 * that stopped at the bound with server rows possibly remaining.
 */
const pullAllPages = async (): Promise<{ pulled: number; truncated: boolean }> => {
  let totalPulled = 0;
  for (let page = 0; page < MAX_PULL_PAGES; page += 1) {
    const cursorBefore = useCloudSyncStore.getState().cursorRevision;
    const raw = await cloudFetch<unknown>(
      `/api/sync/pull?sinceRevision=${cursorBefore}&limit=${PULL_PAGE_LIMIT}`,
      { method: "GET" },
    );
    const parsed = parseCloudResponse(pullResponseSchema, raw);
    const pulledCount = countSyncRows(parsed.changes);
    if (pulledCount > 0) {
      await importSyncData(parsed.changes);
      totalPulled += pulledCount;
    }
    useCloudSyncStore.getState().advanceCursor(parsed.nextCursor);
    if (!parsed.hasMore) {
      return { pulled: totalPulled, truncated: false };
    }
    if (parsed.nextCursor <= cursorBefore) {
      return { pulled: totalPulled, truncated: false };
    }
  }
  return { pulled: totalPulled, truncated: true };
};

/**
 * A pull that lands rows can race the index route: on a relaunch
 * during the post-identity-switch pull, app/index.tsx memoizes
 * `hasExistingData` before the pull imports anything and routes to
 * onboarding, which never re-checks. Mirror the index bypass
 * deterministically: once a pull has produced local wallets,
 * onboarding is moot. Onboarding finalization inserts wallets in one
 * transaction, so this cannot fire mid-onboarding without data.
 */
const reconcileOnboardingAfterPull = (): void => {
  const walletCount = db.select({ value: count() }).from(Wallets).all()[0]?.value ?? 0;
  if (walletCount === 0) return;
  const settings = useSettingsStore.getState();
  if (!settings.hasCompletedOnboarding) {
    settings.setHasCompletedOnboarding(true);
  }
};

/**
 * One full cloud sync cycle: pull → push delta → pull again.
 * Cursor and push watermark only advance past sub-steps that
 * already succeeded, so any failure leaves the next cycle able to
 * resume from the last consistent point; `lastError` records the
 * machine-readable failure code (never payload content) for the UI.
 */
export const runCloudSync = async (
  reason: "foreground" | "manual" | "first-login",
): Promise<{ revision: number; pushed: number; pulled: number }> => {
  if (useCloudSyncStore.getState().isSyncing) {
    throw new CloudSyncError("sync-in-progress");
  }
  useCloudSyncStore.getState().setSyncingState({ isSyncing: true, lastError: null });
  try {
    const user = await getCurrentCloudUser();
    if (!user) {
      throw new CloudSyncError("not-signed-in");
    }
    const store = useCloudSyncStore.getState();
    const marker = store.cloudUserId;
    if (marker && marker !== user.id) {
      throw new CloudSyncError("identity-mismatch");
    }
    if (store.adoptionPending && reason !== "first-login") {
      throw new CloudSyncError("adoption-pending");
    }
    if (!marker) {
      // No identity marker yet: local data (if any) was never bound
      // to an account, so uploading it requires the explicit
      // adoption confirmation flow — never a silent first push.
      // With nothing local, binding the marker is safe as-is.
      if (hasLocalFinancialData()) {
        throw new CloudSyncError("adoption-pending");
      }
      store.setCloudUserId(user.id);
    }

    const pulledFirst = (await pullAllPages()).pulled;
    if (pulledFirst > 0) {
      reconcileOnboardingAfterPull();
    }

    // WHY the watermark is captured BEFORE collecting (not at
    // response time): a row edited locally while the push is in
    // flight is not in this payload, and with a response-time
    // watermark its `updatedAt` could fall before the watermark
    // and be skipped forever. The collect-start time can only
    // re-include rows already pushed (harmless under LWW), never
    // skip an unpushed edit.
    const pushStartISO = new Date().toISOString();
    const exportData = await getSyncExportData();
    const changes = collectPushChangesSince(
      exportData,
      useCloudSyncStore.getState().pushWatermarkISO,
    );
    const pushed = countSyncRows(changes);
    const pushRaw = await cloudFetch<unknown>("/api/sync/push", {
      method: "POST",
      body: { deviceId: ensureDeviceId(), changes },
    });
    parseCloudResponse(pushResponseSchema, pushRaw);

    // Mark `syncedAt` BEFORE advancing the watermark: if marking
    // fails, the old watermark stays and the next cycle re-pushes
    // the same delta (harmless duplicate under LWW). The reverse
    // order would lose nothing either — `syncedAt` is only a
    // journal, never the watermark source — but marking first
    // keeps both failure modes on the safe side.
    if (changes.transactions.length > 0) {
      db.update(Transactions)
        .set({ syncedAt: new Date() })
        .where(
          inArray(
            Transactions.id,
            changes.transactions.map((transaction) => transaction.id),
          ),
        )
        .run();
    }
    useCloudSyncStore.getState().setPushWatermark(pushStartISO);

    const pulledSecond = await pullAllPages();
    if (pulledSecond.pulled > 0) {
      reconcileOnboardingAfterPull();
    }
    // Honest last-synced: only stamp it when the closing pull
    // drained to completion; a bound-truncated pull may still
    // have server rows outstanding.
    if (!pulledSecond.truncated) {
      useCloudSyncStore.getState().setLastSyncedAt(new Date().toISOString());
    }

    return {
      revision: useCloudSyncStore.getState().cursorRevision,
      pushed,
      pulled: pulledFirst + pulledSecond.pulled,
    };
  } catch (err) {
    const code: CloudSyncErrorCode = err instanceof CloudSyncError ? err.code : "request-failed";
    useCloudSyncStore.getState().setSyncingState({ lastError: code });
    logger.warn("Cloud sync failed", { code });
    throw err instanceof CloudSyncError ? err : new CloudSyncError(code);
  } finally {
    // Only the in-flight flag: clearing `lastError` here would erase
    // the failure the catch block just recorded for the UI.
    useCloudSyncStore.getState().setSyncingState({ isSyncing: false });
  }
};

/**
 * Local JSON backup via the existing share-sheet export. Used by the
 * identity-switch dialog as the recommended primary action before any
 * destructive step; errors propagate so the card can surface them.
 */
export const exportLocalBackup = async (): Promise<void> => {
  await exportSyncDataJSON();
};

/**
 * Deletes every local financial row plus the tombstones describing
 * them in ONE SQLite transaction, then clears account-bound sync state
 * and re-arms onboarding. Used only by the identity-switch path: local
 * data belonging to the previous account must never be merged into the
 * newly signed-in account.
 *
 * FK-safe child-first order (db/schema.ts):
 * - transactions reference wallets (`walletId`, `targetWalletId`,
 *   onDelete "restrict") and categories (`categoryId`, "restrict");
 * - budgets reference categories ("cascade");
 * - after both are gone wallets and categories have no children;
 * - tombstones have no FK but must not outlive the rows they describe:
 *   a stale tombstone would delete a re-pulled server row with the same
 *   id on a later merge.
 */
export const wipeLocalFinancialData = async (): Promise<void> => {
  db.transaction((tx) => {
    tx.delete(Transactions).run();
    tx.delete(Budgets).run();
    tx.delete(Wallets).run();
    tx.delete(Categories).run();
    tx.delete(Tombstones).run();
  });
  // In-memory stores still hold the deleted rows; the same event a
  // merge emits refreshes them. Emitted here too because a first pull
  // from an empty server account brings no rows and thus no event.
  EventBus.emit("sync:completed");
  useCloudSyncStore.getState().resetSyncState();
  // Only the onboarding flag is reset: theme, language, currency and
  // the app-lock PIN are device preferences, not account data. The
  // index route re-completes onboarding automatically when a later
  // pull brings server wallets back (app/index.tsx: hasExistingData
  // bypass), so an empty server account lands on onboarding instead.
  useSettingsStore.getState().setHasCompletedOnboarding(false);
};
