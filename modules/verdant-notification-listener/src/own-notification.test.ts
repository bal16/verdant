import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { IngestResult, PendingDraft } from "./draft-store";
import {
  buildOwnNotificationPayload,
  computeNotificationId,
  computeRequestCode,
  MAX_DRAFT_ID_LENGTH,
  notificationModeForIngest,
  OWN_NOTIFICATION_ACTION_DISMISS,
  OWN_NOTIFICATION_ACTION_IGNORE,
  OWN_NOTIFICATION_ACTION_OPEN,
  OWN_NOTIFICATION_AUTO_CANCEL,
  OWN_NOTIFICATION_BODY,
  OWN_NOTIFICATION_CHANNEL,
  OWN_NOTIFICATION_CHANNEL_ID,
  OWN_NOTIFICATION_ONGOING,
  OWN_NOTIFICATION_PENDING_INTENT_FLAGS,
  OWN_NOTIFICATION_TARGET,
  OWN_NOTIFICATION_TITLE,
  OWN_NOTIFICATION_VISIBILITY,
  validateDraftId,
} from "./own-notification";

const DRAFT_ID = "draft-abc123XYZ";
const EXTRA_SENTINELS = [
  "25000",
  "Rp25.000",
  "Kopi Pagi Lab",
  "RAWTITLE_SENTINEL",
  "RAWTEXT_SENTINEL",
  "Bank Alpha",
  "id.spike.bankalpha",
  "account-1234",
];
const MAX_31_BIT = 0x7fffffff;

function ingestResult(status: IngestResult["status"]): IngestResult {
  if (status === "created" || status === "updated") {
    return {
      status,
      draft: { id: DRAFT_ID } as PendingDraft,
      shouldPostOrUpdateNotification: true,
    };
  }
  if (status === "deduped") {
    return {
      status,
      draft: { id: DRAFT_ID } as PendingDraft,
      shouldPostOrUpdateNotification: false,
      reason: "repost_window",
    };
  }
  return { status, shouldPostOrUpdateNotification: false, reason: "orphan_group_summary" };
}

describe("channel and generic content contract", () => {
  it("defines a silent, lock-screen-safe draft channel", () => {
    assert.equal(OWN_NOTIFICATION_CHANNEL_ID, "quick-insert-drafts-v1");
    assert.equal(OWN_NOTIFICATION_CHANNEL.id, OWN_NOTIFICATION_CHANNEL_ID);
    assert.equal(OWN_NOTIFICATION_CHANNEL.name, "Transaction drafts");
    assert.equal(OWN_NOTIFICATION_CHANNEL.importance, "default");
    assert.equal(OWN_NOTIFICATION_CHANNEL.sound, null);
    assert.equal(OWN_NOTIFICATION_CHANNEL.vibration, false);
    assert.equal(OWN_NOTIFICATION_CHANNEL.lockscreenVisibility, "secret");
    assert.equal(OWN_NOTIFICATION_CHANNEL.showBadge, false);
    assert.equal(typeof OWN_NOTIFICATION_CHANNEL.description, "string");
    assert.ok(OWN_NOTIFICATION_CHANNEL.description.length > 0);
  });

  it("uses fixed generic title/body with no sensitive or identifying terms", () => {
    assert.equal(OWN_NOTIFICATION_TITLE, "Transaction detected");
    assert.ok(OWN_NOTIFICATION_BODY.length > 0);
    for (const text of [OWN_NOTIFICATION_TITLE, OWN_NOTIFICATION_BODY]) {
      assert.equal(/\d/.test(text), false, `digits in generic copy: ${text}`);
      assert.equal(
        /Rp|IDR|\$|bank|merchant|account|draft|id\.spike/i.test(text),
        false,
        `sensitive term in generic copy: ${text}`,
      );
    }
    assert.equal(OWN_NOTIFICATION_VISIBILITY, "secret");
    assert.equal(OWN_NOTIFICATION_AUTO_CANCEL, true);
    assert.equal(OWN_NOTIFICATION_ONGOING, false);
  });

  it("never mutates the frozen channel/flag/target contracts", () => {
    assert.equal(Object.isFrozen(OWN_NOTIFICATION_CHANNEL), true);
    assert.equal(Object.isFrozen(OWN_NOTIFICATION_PENDING_INTENT_FLAGS), true);
    assert.equal(Object.isFrozen(OWN_NOTIFICATION_TARGET), true);
    assert.deepEqual(
      [...OWN_NOTIFICATION_PENDING_INTENT_FLAGS],
      ["FLAG_IMMUTABLE", "FLAG_UPDATE_CURRENT"],
    );
  });
});

describe("buildOwnNotificationPayload", () => {
  it("is deterministic for the same draft and mode", () => {
    const a = buildOwnNotificationPayload(DRAFT_ID, { mode: "post" });
    const b = buildOwnNotificationPayload(DRAFT_ID, { mode: "post" });
    assert.deepEqual(a, b);
    assert.equal(JSON.stringify(a), JSON.stringify(b));
    assert.deepEqual(JSON.parse(JSON.stringify(a)), a);
  });

  it("keeps a stable notificationId across post/update and toggles onlyAlertOnce", () => {
    const post = buildOwnNotificationPayload(DRAFT_ID, { mode: "post" });
    const update = buildOwnNotificationPayload(DRAFT_ID, { mode: "update" });
    assert.equal(post.notificationId, update.notificationId);
    assert.equal(post.onlyAlertOnce, false);
    assert.equal(update.onlyAlertOnce, true);
    assert.equal(buildOwnNotificationPayload(DRAFT_ID).onlyAlertOnce, false);
  });

  it("produces a positive signed 31-bit nonzero notificationId and requestCodes", () => {
    const payload = buildOwnNotificationPayload(DRAFT_ID);
    for (const value of [
      payload.notificationId,
      payload.contentIntent.requestCode,
      payload.deleteIntent.requestCode,
      payload.actions[0].pendingIntent.requestCode,
    ]) {
      assert.equal(Number.isInteger(value), true);
      assert.ok(value >= 1 && value <= MAX_31_BIT);
    }
    assert.equal(computeNotificationId(DRAFT_ID), payload.notificationId);
    assert.equal(computeRequestCode(DRAFT_ID, "content"), payload.contentIntent.requestCode);
  });

  it("carries no amount, merchant, or raw title/text sentinels in serialized payload", () => {
    const payload = buildOwnNotificationPayload(DRAFT_ID, { mode: "post" });
    const serialized = JSON.stringify(payload);
    for (const sentinel of EXTRA_SENTINELS) {
      assert.equal(serialized.includes(sentinel), false, `leaked sentinel: ${sentinel}`);
    }
    assert.equal("amount" in payload, false);
    assert.equal("merchant" in payload, false);
    assert.equal("rawTitle" in payload, false);
    assert.equal("rawText" in payload, false);
    assert.equal("dataUri" in payload, false);
    assert.deepEqual(Object.keys(payload.extras), ["draftId"]);
    assert.equal(payload.extras.draftId, DRAFT_ID);
  });

  it("uses explicit MainActivity content intent with immutable + update-current flags", () => {
    const content = buildOwnNotificationPayload(DRAFT_ID).contentIntent;
    assert.equal(content.kind, "activity");
    assert.equal(content.packageName, "dev.blly.verdant");
    assert.equal(content.className, "MainActivity");
    assert.equal(content.action, OWN_NOTIFICATION_ACTION_OPEN);
    assert.deepEqual([...content.flags], ["FLAG_IMMUTABLE", "FLAG_UPDATE_CURRENT"]);
    assert.equal(content.flags.includes("FLAG_MUTABLE"), false);
    assert.deepEqual(Object.keys(content.extras), ["draftId"]);
    assert.equal(content.extras.draftId, DRAFT_ID);
  });

  it("uses explicit receiver broadcasts for deleteIntent and Ignore action", () => {
    const payload = buildOwnNotificationPayload(DRAFT_ID);
    for (const intent of [payload.deleteIntent, payload.actions[0].pendingIntent]) {
      assert.equal(intent.kind, "broadcast");
      assert.equal(intent.packageName, "dev.blly.verdant");
      assert.equal(intent.className, "QuickInsertActionReceiver");
      assert.deepEqual([...intent.flags], ["FLAG_IMMUTABLE", "FLAG_UPDATE_CURRENT"]);
      assert.equal(intent.flags.includes("FLAG_MUTABLE"), false);
      assert.deepEqual(Object.keys(intent.extras), ["draftId"]);
      assert.equal(intent.extras.draftId, DRAFT_ID);
    }
    assert.equal(payload.deleteIntent.action, OWN_NOTIFICATION_ACTION_DISMISS);
    assert.equal(payload.actions[0].actionString, OWN_NOTIFICATION_ACTION_IGNORE);
  });

  it("keeps extras exactly draftId on every intent", () => {
    const payload = buildOwnNotificationPayload(DRAFT_ID);
    const intents = [
      payload.contentIntent,
      payload.deleteIntent,
      ...payload.actions.map((a) => a.pendingIntent),
    ];
    assert.equal(intents.length, 3);
    for (const intent of intents) {
      assert.deepEqual(Object.keys(intent.extras), ["draftId"]);
      assert.equal(intent.extras.draftId, DRAFT_ID);
    }
  });

  it("derives distinct notificationIds and requestCodes for different drafts", () => {
    const ids = new Set<number>();
    const contentCodes = new Set<number>();
    for (let i = 0; i < 44; i += 1) {
      const payload = buildOwnNotificationPayload(`draft-${i}`);
      ids.add(payload.notificationId);
      contentCodes.add(payload.contentIntent.requestCode);
    }
    assert.equal(ids.size, 44);
    assert.equal(contentCodes.size, 44);
  });

  it("domain-separates requestCodes by action for the same draft", () => {
    const payload = buildOwnNotificationPayload(DRAFT_ID);
    const codes = [
      payload.contentIntent.requestCode,
      payload.deleteIntent.requestCode,
      payload.actions[0].pendingIntent.requestCode,
    ];
    assert.equal(new Set(codes).size, 3);
  });

  it("sets secret visibility, generic public-safe content, autoCancel, and non-ongoing", () => {
    const payload = buildOwnNotificationPayload(DRAFT_ID);
    assert.equal(payload.channelId, OWN_NOTIFICATION_CHANNEL_ID);
    assert.equal(payload.visibility, "secret");
    assert.equal(payload.autoCancel, true);
    assert.equal(payload.ongoing, false);
    assert.equal(payload.title, OWN_NOTIFICATION_TITLE);
    assert.equal(payload.body, OWN_NOTIFICATION_BODY);
    assert.deepEqual(payload.publicSafeContent, {
      title: OWN_NOTIFICATION_TITLE,
      body: OWN_NOTIFICATION_BODY,
    });
  });

  it("has exactly one generic Ignore action and no Save action", () => {
    const payload = buildOwnNotificationPayload(DRAFT_ID);
    assert.equal(payload.actions.length, 1);
    assert.equal(payload.actions[0].actionId, "ignore");
    assert.equal(payload.actions[0].title, "Ignore");
    assert.equal(payload.actions[0].actionString, "dev.blly.verdant.quickinsert.action.IGNORE");
    const serialized = JSON.stringify(payload.actions);
    assert.equal(/save|auto.?save/i.test(serialized), false);
  });

  it("rejects unknown modes", () => {
    assert.throws(
      () => buildOwnNotificationPayload(DRAFT_ID, { mode: "silent" as "post" }),
      /unknown own-notification mode/,
    );
  });
});

describe("draft ID validation", () => {
  it("accepts ordinary opaque draft IDs", () => {
    for (const id of ["draft-1", "abc123XYZ", "a.b_c-d", "x".repeat(MAX_DRAFT_ID_LENGTH)]) {
      assert.equal(validateDraftId(id), id);
      assert.equal(buildOwnNotificationPayload(id).extras.draftId, id);
    }
  });

  it("rejects empty, whitespace, control-char, and overlong draft IDs", () => {
    const invalid = [
      "",
      "   ",
      "draft 1",
      "leading ",
      " trailing",
      "tab\tid",
      "newline\nid",
      "null\u0000id",
      "del\u007fid",
      "nbsp\u00a0id",
      "x".repeat(MAX_DRAFT_ID_LENGTH + 1),
      42 as unknown as string,
    ];
    for (const id of invalid) {
      assert.throws(() => validateDraftId(id), Error, `expected rejection for: ${String(id)}`);
      assert.throws(() => buildOwnNotificationPayload(id), Error);
      assert.throws(() => computeNotificationId(id), Error);
    }
  });
});

describe("notificationModeForIngest", () => {
  it("maps created to post and updated to update", () => {
    assert.equal(notificationModeForIngest(ingestResult("created")), "post");
    assert.equal(notificationModeForIngest(ingestResult("updated")), "update");
  });

  it("returns null for deduped and ignored results", () => {
    assert.equal(notificationModeForIngest(ingestResult("deduped")), null);
    assert.equal(notificationModeForIngest(ingestResult("ignored")), null);
  });
});
