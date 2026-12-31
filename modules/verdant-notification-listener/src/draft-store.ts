/**
 * Pending-draft store for the notification quick-insert spike (Task 3, non-device).
 *
 * Privacy contract: only structured draft fields and domain-separated local
 * hashes are persisted. Raw Android `notificationKey`/`groupKey` strings and
 * notification title/text never enter storage; no logging, clock, network,
 * database, or AsyncStorage imports are used here. All persistence goes through
 * the injected `DraftStorage`, and every public operation is serialized through
 * an internal promise queue.
 */
import type { DraftType } from "./types";

export const DRAFT_STORAGE_KEY = "@verdant/quick-insert-spike/drafts/v1";
export const DRAFT_STATE_VERSION = 1;
export const DEFAULT_DRAFT_TTL_MS = 15 * 60 * 1000;
export const DEFAULT_REPOST_WINDOW_MS = 10 * 1000;

export type PendingDraft = {
  id: string;
  pkg: string;
  postTime: number;
  type: DraftType;
  amount: number;
  merchant: string;
  transactionDate: number;
  templateId: string;
  notificationKeyHash: string;
  groupKeyHash: string | null;
  dedupeHash: string;
  createdAt: number;
  updatedAt: number;
  expiresAt: number;
};

/**
 * Structurally compatible with `ParsedDraft` plus Android key metadata.
 * Extra fields on a parsed result are ignored; title/text are never read.
 */
export type DraftStoreCandidate = {
  pkg: string;
  postTime: number;
  type: DraftType;
  amount: number;
  merchant: string;
  templateId: string;
  notificationKey: string;
  groupKey?: string | null;
  isGroupSummary?: boolean;
};

/** Minimal AsyncStorage-compatible surface used for draft persistence. */
export interface DraftStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export type DraftStoreOptions = {
  storage: DraftStorage;
  now: () => number;
  generateId: () => string;
  ttlMs?: number;
  repostWindowMs?: number;
  storageKey?: string;
};

export type IngestResult =
  | {
      status: "created" | "updated";
      draft: PendingDraft;
      shouldPostOrUpdateNotification: true;
    }
  | {
      status: "deduped";
      draft: PendingDraft;
      shouldPostOrUpdateNotification: false;
      reason: "repost_window" | "group_key" | "group_summary";
    }
  | {
      status: "ignored";
      shouldPostOrUpdateNotification: false;
      reason: "orphan_group_summary" | "invalid_input";
    };

type StoredEnvelope = {
  version: number;
  drafts: PendingDraft[];
};

const HASH_DOMAIN_NOTIFICATION_KEY = "verdant.quick-insert.notificationKey.v1";
const HASH_DOMAIN_GROUP_KEY = "verdant.quick-insert.groupKey.v1";
const HASH_DOMAIN_DEDUPE = "verdant.quick-insert.dedupe.v1";
const HEX_16 = /^[0-9a-f]{16}$/;
const FORBIDDEN_STORED_FIELDS = new Set([
  "notificationKey",
  "groupKey",
  "title",
  "text",
  "body",
  "raw",
]);

const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

function fnv1a32(input: string, seed: number): number {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, FNV_PRIME) >>> 0;
  }
  return hash >>> 0;
}

/**
 * Deterministic non-cryptographic local hash (two 32-bit FNV-1a passes,
 * 16 lowercase hex chars). Domain-separated and length-framed so distinct
 * field tuples do not alias and hashes cannot be compared across domains.
 */
export function computeLocalHash(domain: string, ...parts: readonly string[]): string {
  const framed = `${domain.length}:${domain}|${parts.map((p) => `${p.length}:${p}`).join("|")}`;
  const first = fnv1a32(framed, FNV_OFFSET_BASIS);
  const second = fnv1a32(`${first.toString(16).padStart(8, "0")}|${framed}`, first ^ 0x9e3779b9);
  return first.toString(16).padStart(8, "0") + second.toString(16).padStart(8, "0");
}

/** Trim, collapse whitespace, and lowercase for canonical merchant identity. */
export function normalizeMerchant(merchant: string): string {
  return merchant.trim().replace(/\s+/g, " ").toLowerCase();
}

/** Structured identity hash: pkg, type, whole-unit amount, normalized merchant. */
export function computeDedupeHash(
  candidate: Pick<DraftStoreCandidate, "pkg" | "type" | "amount" | "merchant">,
): string {
  return computeLocalHash(
    HASH_DOMAIN_DEDUPE,
    candidate.pkg,
    candidate.type,
    String(candidate.amount),
    normalizeMerchant(candidate.merchant),
  );
}

function computeNotificationKeyHash(pkg: string, notificationKey: string): string {
  return computeLocalHash(HASH_DOMAIN_NOTIFICATION_KEY, pkg, notificationKey);
}

function computeGroupKeyHash(pkg: string, groupKey: string): string {
  return computeLocalHash(HASH_DOMAIN_GROUP_KEY, pkg, groupKey);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isDraftType(value: unknown): value is DraftType {
  return value === "expense" || value === "income";
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isValidCandidate(candidate: DraftStoreCandidate): boolean {
  if (!candidate || typeof candidate !== "object") return false;
  if (!isNonEmptyString(candidate.pkg)) return false;
  if (!isNonEmptyString(candidate.templateId)) return false;
  if (!isNonEmptyString(candidate.notificationKey)) return false;
  if (!isNonEmptyString(candidate.merchant)) return false;
  if (!isDraftType(candidate.type)) return false;
  if (!Number.isInteger(candidate.amount) || candidate.amount <= 0) return false;
  if (!isFiniteNumber(candidate.postTime)) return false;
  if (candidate.groupKey != null && typeof candidate.groupKey !== "string") return false;
  if (candidate.isGroupSummary != null && typeof candidate.isGroupSummary !== "boolean") {
    return false;
  }
  return true;
}

function isValidStoredDraft(value: unknown): value is PendingDraft {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  for (const key of FORBIDDEN_STORED_FIELDS) {
    if (key in record) return false;
  }
  return (
    isNonEmptyString(record.id) &&
    isNonEmptyString(record.pkg) &&
    isFiniteNumber(record.postTime) &&
    isDraftType(record.type) &&
    Number.isInteger(record.amount) &&
    (record.amount as number) > 0 &&
    isNonEmptyString(record.merchant) &&
    isFiniteNumber(record.transactionDate) &&
    isNonEmptyString(record.templateId) &&
    typeof record.notificationKeyHash === "string" &&
    HEX_16.test(record.notificationKeyHash) &&
    (record.groupKeyHash === null ||
      (typeof record.groupKeyHash === "string" && HEX_16.test(record.groupKeyHash))) &&
    typeof record.dedupeHash === "string" &&
    HEX_16.test(record.dedupeHash) &&
    isFiniteNumber(record.createdAt) &&
    isFiniteNumber(record.updatedAt) &&
    isFiniteNumber(record.expiresAt)
  );
}

function parseEnvelope(raw: string | null): PendingDraft[] {
  if (raw === null || raw.length === 0) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!parsed || typeof parsed !== "object") return [];
  const envelope = parsed as Partial<StoredEnvelope>;
  if (envelope.version !== DRAFT_STATE_VERSION || !Array.isArray(envelope.drafts)) return [];
  // Copy every field so callers can never hold a reference into stored state.
  return envelope.drafts.filter(isValidStoredDraft).map(cloneDraft);
}

function cloneDraft(draft: PendingDraft): PendingDraft {
  return { ...draft };
}

function normalizedGroupKey(candidate: DraftStoreCandidate): string | null {
  const raw = candidate.groupKey;
  if (raw == null) return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** In-memory DraftStorage for tests and offline simulation ONLY (not durable, not encrypted). */
export class MemoryDraftStorage implements DraftStorage {
  private readonly entries = new Map<string, string>();

  async getItem(key: string): Promise<string | null> {
    return this.entries.get(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    this.entries.set(key, value);
  }

  async removeItem(key: string): Promise<void> {
    this.entries.delete(key);
  }

  /** Test inspection helper for raw persisted JSON. */
  readRaw(key: string): string | null {
    return this.entries.get(key) ?? null;
  }
}

export function createMemoryDraftStorage(): MemoryDraftStorage {
  return new MemoryDraftStorage();
}

/**
 * Serialized, storage-backed pending-draft store. All timestamps come from the
 * injected `now()` and all IDs from `generateId()`; no wall-clock access.
 */
export class DraftStore {
  private readonly options: Required<DraftStoreOptions>;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(options: DraftStoreOptions) {
    const ttlMs = options.ttlMs ?? DEFAULT_DRAFT_TTL_MS;
    const repostWindowMs = options.repostWindowMs ?? DEFAULT_REPOST_WINDOW_MS;
    if (!isFiniteNumber(ttlMs) || ttlMs <= 0) {
      throw new RangeError("ttlMs must be a finite number > 0");
    }
    if (!isFiniteNumber(repostWindowMs) || repostWindowMs < 0) {
      throw new RangeError("repostWindowMs must be a finite number >= 0");
    }
    this.options = {
      storage: options.storage,
      now: options.now,
      generateId: options.generateId,
      ttlMs,
      repostWindowMs,
      storageKey: options.storageKey ?? DRAFT_STORAGE_KEY,
    };
  }

  /** Serializes all operations; a rejected operation never poisons the queue. */
  private run<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.queue.then(operation, operation);
    this.queue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  private async loadAll(): Promise<PendingDraft[]> {
    return parseEnvelope(await this.options.storage.getItem(this.options.storageKey));
  }

  private async loadActive(now: number): Promise<PendingDraft[]> {
    return (await this.loadAll()).filter((draft) => now < draft.expiresAt);
  }

  private async save(drafts: readonly PendingDraft[]): Promise<void> {
    const envelope: StoredEnvelope = {
      version: DRAFT_STATE_VERSION,
      drafts: drafts.map(cloneDraft),
    };
    await this.options.storage.setItem(this.options.storageKey, JSON.stringify(envelope));
  }

  ingest(candidate: DraftStoreCandidate): Promise<IngestResult> {
    return this.run(async () => {
      if (!isValidCandidate(candidate)) {
        return {
          status: "ignored",
          shouldPostOrUpdateNotification: false,
          reason: "invalid_input",
        };
      }

      const now = this.options.now();
      const active = await this.loadActive(now);
      const pkg = candidate.pkg.trim();
      const notificationKey = candidate.notificationKey.trim();
      const notificationKeyHash = computeNotificationKeyHash(pkg, notificationKey);
      const groupKey = normalizedGroupKey(candidate);
      const groupKeyHash = groupKey === null ? null : computeGroupKeyHash(pkg, groupKey);
      const dedupeHash = computeDedupeHash(candidate);
      const merchant = candidate.merchant.trim().replace(/\s+/g, " ");

      // (a) Same package + same notificationKey: update the existing draft in place.
      const sameKeyIndex = active.findIndex(
        (draft) => draft.pkg === pkg && draft.notificationKeyHash === notificationKeyHash,
      );
      if (sameKeyIndex !== -1) {
        const existing = active[sameKeyIndex];
        const updated: PendingDraft = {
          id: existing.id,
          pkg,
          postTime: candidate.postTime,
          type: candidate.type,
          amount: candidate.amount,
          merchant,
          transactionDate: candidate.postTime,
          templateId: candidate.templateId.trim(),
          notificationKeyHash,
          groupKeyHash,
          dedupeHash,
          createdAt: existing.createdAt,
          updatedAt: now,
          expiresAt: now + this.options.ttlMs,
        };
        active[sameKeyIndex] = updated;
        await this.save(active);
        return {
          status: "updated",
          draft: cloneDraft(updated),
          shouldPostOrUpdateNotification: true,
        };
      }

      // (b) Group membership collapses additional notifications into the first draft.
      if (groupKeyHash !== null) {
        const groupDraft = active.find(
          (draft) => draft.pkg === pkg && draft.groupKeyHash === groupKeyHash,
        );
        if (groupDraft) {
          return {
            status: "deduped",
            draft: cloneDraft(groupDraft),
            shouldPostOrUpdateNotification: false,
            reason: candidate.isGroupSummary === true ? "group_summary" : "group_key",
          };
        }
      }

      // (c) A summary with no backing group draft must not create a draft.
      if (candidate.isGroupSummary === true) {
        return {
          status: "ignored",
          shouldPostOrUpdateNotification: false,
          reason: "orphan_group_summary",
        };
      }

      // (d) Repost of the same structured identity inside the repost window.
      const repost = active.find(
        (draft) =>
          draft.dedupeHash === dedupeHash &&
          now >= draft.updatedAt &&
          now - draft.updatedAt <= this.options.repostWindowMs,
      );
      if (repost) {
        return {
          status: "deduped",
          draft: cloneDraft(repost),
          shouldPostOrUpdateNotification: false,
          reason: "repost_window",
        };
      }

      // (e) Create a new pending draft.
      const draft: PendingDraft = {
        id: this.options.generateId(),
        pkg,
        postTime: candidate.postTime,
        type: candidate.type,
        amount: candidate.amount,
        merchant,
        transactionDate: candidate.postTime,
        templateId: candidate.templateId.trim(),
        notificationKeyHash,
        groupKeyHash,
        dedupeHash,
        createdAt: now,
        updatedAt: now,
        expiresAt: now + this.options.ttlMs,
      };
      active.push(draft);
      await this.save(active);
      return {
        status: "created",
        draft: cloneDraft(draft),
        shouldPostOrUpdateNotification: true,
      };
    });
  }

  list(): Promise<PendingDraft[]> {
    return this.run(async () => (await this.loadActive(this.options.now())).map(cloneDraft));
  }

  get(id: string): Promise<PendingDraft | null> {
    return this.run(async () => {
      const draft = (await this.loadActive(this.options.now())).find((entry) => entry.id === id);
      return draft ? cloneDraft(draft) : null;
    });
  }

  consume(id: string): Promise<PendingDraft | null> {
    return this.removeById(id);
  }

  ignore(id: string): Promise<PendingDraft | null> {
    return this.removeById(id);
  }

  dismiss(id: string): Promise<PendingDraft | null> {
    return this.removeById(id);
  }

  private removeById(id: string): Promise<PendingDraft | null> {
    return this.run(async () => {
      const active = await this.loadActive(this.options.now());
      const index = active.findIndex((draft) => draft.id === id);
      if (index === -1) return null;
      const [removed] = active.splice(index, 1);
      await this.save(active);
      return cloneDraft(removed);
    });
  }

  clearAll(): Promise<PendingDraft[]> {
    return this.run(async () => {
      const active = await this.loadActive(this.options.now());
      await this.save([]);
      return active.map(cloneDraft);
    });
  }

  cleanupExpired(): Promise<PendingDraft[]> {
    return this.run(async () => {
      const now = this.options.now();
      const all = await this.loadAll();
      const active = all.filter((draft) => now < draft.expiresAt);
      const removed = all.filter((draft) => now >= draft.expiresAt);
      await this.save(active);
      return removed.map(cloneDraft);
    });
  }

  cleanupOrphans(activeDraftIds: ReadonlySet<string>): Promise<PendingDraft[]> {
    return this.run(async () => {
      const active = await this.loadActive(this.options.now());
      const kept = active.filter((draft) => activeDraftIds.has(draft.id));
      const removed = active.filter((draft) => !activeDraftIds.has(draft.id));
      await this.save(kept);
      return removed.map(cloneDraft);
    });
  }
}
