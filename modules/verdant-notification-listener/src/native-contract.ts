/**
 * Pure JS contract constants/helpers for the native notification listener module.
 * No React Native / Expo native imports - safe for node:test.
 */

export const NATIVE_MODULE_NAME = "VerdantNotificationListener";

export const OWN_NOTIFICATION_CHANNEL_ID = "quick-insert-drafts-v1";
export const DEFAULT_DRAFT_TTL_MS = 15 * 60 * 1000;
export const DEFAULT_REPOST_WINDOW_MS = 10 * 1000;

export const PENDING_DRAFT_FIELDS = [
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
] as const;

export const FORBIDDEN_RAW_FIELDS = [
  "title",
  "text",
  "raw",
  "body",
  "notificationKey",
  "groupKey",
  "extras",
] as const;

const PACKAGE_NAME_REGEX = /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/;

export function isValidPackageName(value: string): boolean {
  return PACKAGE_NAME_REGEX.test(value.trim());
}

export function normalizeAllowlist(packages: readonly string[]): string[] {
  const cleaned = packages.map((pkg) => pkg.trim()).filter((pkg) => pkg.length > 0);
  for (const pkg of cleaned) {
    if (!isValidPackageName(pkg)) {
      throw new Error(`Invalid package name: ${pkg}`);
    }
  }
  return [...new Set(cleaned)].sort();
}

export function hasOnlyStructuredDraftFields(
  value: Record<string, unknown>,
): { ok: true } | { ok: false; unexpected: string[]; missing: string[] } {
  const keys = Object.keys(value).sort();
  const allowed = new Set<string>(PENDING_DRAFT_FIELDS);
  const unexpected = keys.filter((key) => !allowed.has(key));
  const missing = PENDING_DRAFT_FIELDS.filter((key) => !(key in value));
  if (unexpected.length > 0 || missing.length > 0) {
    return { ok: false, unexpected, missing };
  }
  return { ok: true };
}

export function containsForbiddenRawFields(value: Record<string, unknown>): string[] {
  return FORBIDDEN_RAW_FIELDS.filter((key) => key in value);
}
