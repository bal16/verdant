/**
 * Pure own-notification contract/builder for the notification quick-insert spike
 * (Task 3, non-device).
 *
 * Models the SpendSense draft notification that a later Kotlin `OwnNotification.kt`
 * will render with Android `NotificationCompat`. This module is deterministic and
 * offline: no Android imports, no logging, no I/O, no wall clock, no randomness,
 * and no raw notification title/text, amount, merchant, account, or package data
 * in any notification field. The only per-draft value carried is `draftId`.
 *
 * Android translation notes for the future native poster:
 * - `NotificationChannel(id, name, IMPORTANCE_DEFAULT)` with sound = null,
 *   vibration = false, lockscreenVisibility = VISIBILITY_SECRET, showBadge = false.
 * - `NotificationCompat.Builder(context, channelId)` with fixed generic
 *   `setContentTitle`/`setContentText`, `setVisibility(VISIBILITY_SECRET)`,
 *   `setAutoCancel(true)`, `setOngoing(false)`, and `setOnlyAlertOnce(...)`.
 * - Explicit component `PendingIntent.getActivity` / `getBroadcast` with
 *   `FLAG_IMMUTABLE | FLAG_UPDATE_CURRENT`, unique `requestCode`, and extras
 *   containing exactly `draftId` (no data URI).
 * - `setContentIntent(contentIntent)`, `setDeleteIntent(deleteIntent)`,
 *   `addAction(0, "Ignore", ignorePendingIntent)`; no Save action.
 */
import type { IngestResult } from "./draft-store";
import { computeLocalHash } from "./draft-store";

/** Silent channel: no second alert sound beside the original bank notification. */
export const OWN_NOTIFICATION_CHANNEL_ID = "quick-insert-drafts-v1";
export const OWN_NOTIFICATION_CHANNEL = Object.freeze({
  id: OWN_NOTIFICATION_CHANNEL_ID,
  name: "Transaction drafts",
  description: "Quiet reminders to review a detected transaction. No details are shown.",
  importance: "default",
  sound: null,
  vibration: false,
  lockscreenVisibility: "secret",
  showBadge: false,
});

/** Fixed generic wording; contains no amount, merchant, package, or account data. */
export const OWN_NOTIFICATION_TITLE = "Transaction detected";
export const OWN_NOTIFICATION_BODY =
  "Tap to review and fill the form. Nothing is saved automatically.";

/** SECRET hides notification content entirely on a secure lock screen. */
export const OWN_NOTIFICATION_VISIBILITY = "secret";
export const OWN_NOTIFICATION_AUTO_CANCEL = true;
export const OWN_NOTIFICATION_ONGOING = false;

export const OWN_NOTIFICATION_ACTION_OPEN = "dev.blly.verdant.quickinsert.action.OPEN";
export const OWN_NOTIFICATION_ACTION_IGNORE = "dev.blly.verdant.quickinsert.action.IGNORE";
export const OWN_NOTIFICATION_ACTION_DISMISS = "dev.blly.verdant.quickinsert.action.DISMISS";

/** Explicit Android targets; no implicit intent resolution or custom-scheme data URI. */
export const OWN_NOTIFICATION_TARGET = Object.freeze({
  packageName: "dev.blly.verdant",
  activityClass: "MainActivity",
  receiverClass: "QuickInsertActionReceiver",
});

/**
 * PendingIntent flags by Android constant name (numeric values for Kotlin:
 * FLAG_IMMUTABLE = 0x04000000, FLAG_UPDATE_CURRENT = 0x08000000,
 * FLAG_MUTABLE = 0x02000000). FLAG_MUTABLE is never used.
 */
export const OWN_NOTIFICATION_PENDING_INTENT_FLAGS = Object.freeze([
  "FLAG_IMMUTABLE",
  "FLAG_UPDATE_CURRENT",
]);

export const MAX_DRAFT_ID_LENGTH = 256;

export type OwnNotificationMode = "post" | "update";
export type OwnNotificationPendingIntentFlag =
  (typeof OWN_NOTIFICATION_PENDING_INTENT_FLAGS)[number];
export type OwnNotificationActionString =
  | typeof OWN_NOTIFICATION_ACTION_OPEN
  | typeof OWN_NOTIFICATION_ACTION_IGNORE
  | typeof OWN_NOTIFICATION_ACTION_DISMISS;

export type OwnNotificationPendingIntent = {
  kind: "activity" | "broadcast";
  packageName: string;
  className: string;
  action: OwnNotificationActionString;
  requestCode: number;
  flags: readonly OwnNotificationPendingIntentFlag[];
  /** Exactly one key: `draftId`. No data URI or sensitive extras. */
  extras: { draftId: string };
};

export type OwnNotificationAction = {
  actionId: "ignore";
  actionString: typeof OWN_NOTIFICATION_ACTION_IGNORE;
  title: "Ignore";
  pendingIntent: OwnNotificationPendingIntent;
};

export type OwnNotificationPayload = {
  channelId: typeof OWN_NOTIFICATION_CHANNEL_ID;
  /** Stable positive signed 31-bit ID so same-draft updates replace in place. */
  notificationId: number;
  title: typeof OWN_NOTIFICATION_TITLE;
  body: typeof OWN_NOTIFICATION_BODY;
  visibility: typeof OWN_NOTIFICATION_VISIBILITY;
  autoCancel: typeof OWN_NOTIFICATION_AUTO_CANCEL;
  ongoing: typeof OWN_NOTIFICATION_ONGOING;
  onlyAlertOnce: boolean;
  /** Generic public-safe fallback (SECRET hides content on lock screen entirely). */
  publicSafeContent: {
    title: typeof OWN_NOTIFICATION_TITLE;
    body: typeof OWN_NOTIFICATION_BODY;
  };
  /** Notification-level extras: exactly `{ draftId }`. */
  extras: { draftId: string };
  contentIntent: OwnNotificationPendingIntent;
  deleteIntent: OwnNotificationPendingIntent;
  /** Exactly one Ignore action; no Save action and no auto-save. */
  actions: readonly [OwnNotificationAction];
};

const HASH_DOMAIN_NOTIFICATION_ID = "verdant.quick-insert.notificationId.v1";
const HASH_DOMAIN_REQUEST_CODE = "verdant.quick-insert.requestCode.v1";
const DRAFT_ID_FORBIDDEN_CHARS = /[\p{Cc}\p{Z}]/u;

/** Reject empty, overlarge, whitespace, or control-character draft IDs. */
export function validateDraftId(draftId: string): string {
  if (typeof draftId !== "string") {
    throw new Error("draftId must be a string");
  }
  if (draftId.length === 0) {
    throw new Error("draftId must be a non-empty string");
  }
  if (draftId.length > MAX_DRAFT_ID_LENGTH) {
    throw new Error(`draftId must be at most ${MAX_DRAFT_ID_LENGTH} characters`);
  }
  if (DRAFT_ID_FORBIDDEN_CHARS.test(draftId)) {
    throw new Error("draftId must not contain whitespace or control characters");
  }
  return draftId;
}

/** Fold a 32-bit local hash into 1..0x7fffffff (positive signed 31-bit, nonzero). */
function positive31Bit(domain: string, ...parts: readonly string[]): number {
  const hex = computeLocalHash(domain, ...parts).slice(0, 8);
  const value = Number.parseInt(hex, 16) >>> 0;
  return (value % 0x7fffffff) + 1;
}

/**
 * Deterministic local notification ID. Collisions are theoretically possible
 * with a non-cryptographic 31-bit hash; native code can maintain an ID map if
 * needed. Same draftId always maps to the same ID for in-place updates.
 */
export function computeNotificationId(draftId: string): number {
  return positive31Bit(HASH_DOMAIN_NOTIFICATION_ID, validateDraftId(draftId));
}

/** Domain-separated per-draft + per-action requestCode (positive signed 31-bit). */
export function computeRequestCode(draftId: string, actionKey: string): number {
  return positive31Bit(
    HASH_DOMAIN_REQUEST_CODE,
    validateDraftId(draftId),
    validateDraftId(actionKey),
  );
}

function pendingIntent(
  draftId: string,
  spec: {
    kind: "activity" | "broadcast";
    className: string;
    action: OwnNotificationActionString;
    actionKey: string;
  },
): OwnNotificationPendingIntent {
  return {
    kind: spec.kind,
    packageName: OWN_NOTIFICATION_TARGET.packageName,
    className: spec.className,
    action: spec.action,
    requestCode: computeRequestCode(draftId, spec.actionKey),
    flags: [...OWN_NOTIFICATION_PENDING_INTENT_FLAGS],
    extras: { draftId },
  };
}

/**
 * Build the full generic own-notification payload for one validated draft ID.
 * `mode: "update"` sets `onlyAlertOnce` so replacing a draft does not re-alert.
 */
export function buildOwnNotificationPayload(
  draftId: string,
  options: { mode?: OwnNotificationMode } = {},
): OwnNotificationPayload {
  const id = validateDraftId(draftId);
  const mode = options.mode ?? "post";
  if (mode !== "post" && mode !== "update") {
    throw new Error(`unknown own-notification mode: ${String(mode)}`);
  }

  const contentIntent = pendingIntent(id, {
    kind: "activity",
    className: OWN_NOTIFICATION_TARGET.activityClass,
    action: OWN_NOTIFICATION_ACTION_OPEN,
    actionKey: "content",
  });
  const deleteIntent = pendingIntent(id, {
    kind: "broadcast",
    className: OWN_NOTIFICATION_TARGET.receiverClass,
    action: OWN_NOTIFICATION_ACTION_DISMISS,
    actionKey: "delete",
  });
  const ignoreIntent = pendingIntent(id, {
    kind: "broadcast",
    className: OWN_NOTIFICATION_TARGET.receiverClass,
    action: OWN_NOTIFICATION_ACTION_IGNORE,
    actionKey: "ignore",
  });

  return {
    channelId: OWN_NOTIFICATION_CHANNEL_ID,
    notificationId: computeNotificationId(id),
    title: OWN_NOTIFICATION_TITLE,
    body: OWN_NOTIFICATION_BODY,
    visibility: OWN_NOTIFICATION_VISIBILITY,
    autoCancel: OWN_NOTIFICATION_AUTO_CANCEL,
    ongoing: OWN_NOTIFICATION_ONGOING,
    onlyAlertOnce: mode === "update",
    publicSafeContent: {
      title: OWN_NOTIFICATION_TITLE,
      body: OWN_NOTIFICATION_BODY,
    },
    extras: { draftId: id },
    contentIntent,
    deleteIntent,
    actions: [
      {
        actionId: "ignore",
        actionString: OWN_NOTIFICATION_ACTION_IGNORE,
        title: "Ignore",
        pendingIntent: ignoreIntent,
      },
    ],
  };
}

/** Poster decision from DraftStore ingest status; no I/O or coupling to storage. */
export function notificationModeForIngest(result: IngestResult): OwnNotificationMode | null {
  if (result.status === "created") return "post";
  if (result.status === "updated") return "update";
  return null;
}
