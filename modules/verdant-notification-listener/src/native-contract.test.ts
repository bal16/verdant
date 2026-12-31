import test from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_DRAFT_TTL_MS,
  DEFAULT_REPOST_WINDOW_MS,
  FORBIDDEN_RAW_FIELDS,
  NATIVE_MODULE_NAME,
  OWN_NOTIFICATION_CHANNEL_ID,
  PENDING_DRAFT_FIELDS,
  containsForbiddenRawFields,
  hasOnlyStructuredDraftFields,
  isValidPackageName,
  normalizeAllowlist,
} from "./native-contract";

test("native module contract constants are stable", () => {
  assert.equal(NATIVE_MODULE_NAME, "VerdantNotificationListener");
  assert.equal(OWN_NOTIFICATION_CHANNEL_ID, "quick-insert-drafts-v1");
  assert.equal(DEFAULT_DRAFT_TTL_MS, 15 * 60 * 1000);
  assert.equal(DEFAULT_REPOST_WINDOW_MS, 10 * 1000);
});

test("pending draft shape exposes only structured fields", () => {
  assert.deepEqual(
    [...PENDING_DRAFT_FIELDS],
    [
      "id",
      "pkg",
      "postTime",
      "type",
      "amount",
      "merchant",
      "transactionDate",
      "templateId",
      "notificationKeyHash",
      "groupKeyHash",
      "dedupeHash",
      "createdAt",
      "updatedAt",
      "expiresAt",
    ],
  );
  assert.deepEqual(
    [...FORBIDDEN_RAW_FIELDS],
    ["title", "text", "raw", "body", "notificationKey", "groupKey", "extras"],
  );
});

test("allowlist validation accepts package names and rejects invalid values", () => {
  assert.equal(isValidPackageName("id.spike.bankalpha"), true);
  assert.equal(isValidPackageName("dev.blly.verdant"), true);
  assert.equal(isValidPackageName("com.example.app_1"), true);
  assert.equal(isValidPackageName(""), false);
  assert.equal(isValidPackageName("bankalpha"), false);
  assert.equal(isValidPackageName("1com.bad.pkg"), false);
  assert.equal(isValidPackageName("com.bad..pkg"), false);
  assert.equal(isValidPackageName("com.bad.pkg!"), false);

  assert.deepEqual(
    normalizeAllowlist(["id.spike.bankalpha", " id.spike.bankalpha ", "com.example.app"]),
    ["com.example.app", "id.spike.bankalpha"],
  );
  assert.throws(() => normalizeAllowlist(["ok.pkg.name", "not a package"]));
});

test("structured draft guard rejects raw fields and missing fields", () => {
  const valid = {
    id: "d-1",
    pkg: "id.spike.bankalpha",
    postTime: 1,
    type: "expense",
    amount: 25000,
    merchant: "Kopi",
    transactionDate: 1,
    templateId: "synthetic_qris_v1",
    notificationKeyHash: "a",
    groupKeyHash: null,
    dedupeHash: "b",
    createdAt: 1,
    updatedAt: 1,
    expiresAt: 2,
  };

  assert.deepEqual(hasOnlyStructuredDraftFields(valid), { ok: true });
  assert.deepEqual(containsForbiddenRawFields(valid), []);

  const withRaw = { ...valid, title: "Bank Alpha", text: "Rp25.000" };
  const result = hasOnlyStructuredDraftFields(withRaw);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.deepEqual(result.unexpected, ["text", "title"]);
  }
  assert.deepEqual(containsForbiddenRawFields(withRaw), ["title", "text"]);

  const missing = { ...valid } as Record<string, unknown>;
  delete missing.merchant;
  const missingResult = hasOnlyStructuredDraftFields(missing);
  assert.equal(missingResult.ok, false);
  if (!missingResult.ok) {
    assert.deepEqual(missingResult.missing, ["merchant"]);
  }
});
