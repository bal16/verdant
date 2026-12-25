import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeDedupeHash,
  computeLocalHash,
  DEFAULT_DRAFT_TTL_MS,
  DEFAULT_REPOST_WINDOW_MS,
  DRAFT_STATE_VERSION,
  DRAFT_STORAGE_KEY,
  DraftStore,
  type DraftStoreCandidate,
  type DraftStoreOptions,
  MemoryDraftStorage,
  normalizeMerchant,
  type PendingDraft,
} from "./draft-store";
import { parseNotification } from "./parser";

const T0 = 1_760_000_000_000;
const MINUTE = 60 * 1000;

type Harness = {
  store: DraftStore;
  storage: MemoryDraftStorage;
  setNow: (value: number) => void;
  storageKey: string;
};

function makeHarness(
  overrides: Partial<Omit<DraftStoreOptions, "storage" | "now" | "generateId">> = {},
  startNow = T0,
): Harness {
  let clock = startNow;
  let sequence = 0;
  const storage = new MemoryDraftStorage();
  const storageKey = overrides.storageKey ?? DRAFT_STORAGE_KEY;
  const store = new DraftStore({
    storage,
    now: () => clock,
    generateId: () => `draft-${++sequence}`,
    ...overrides,
  });
  return {
    store,
    storage,
    setNow: (value: number) => {
      clock = value;
    },
    storageKey,
  };
}

function candidate(overrides: Partial<DraftStoreCandidate> = {}): DraftStoreCandidate {
  return {
    pkg: "com.example.synthbank",
    postTime: T0 - 1000,
    type: "expense",
    amount: 25_000,
    merchant: "Kopi Synthetics",
    templateId: "synthbank/id-formal-transfer/debit:body-di",
    notificationKey: "0|com.example.synthbank|1001|42|10123",
    ...overrides,
  };
}

function readEnvelope(
  storage: MemoryDraftStorage,
  key = DRAFT_STORAGE_KEY,
): { version: number; drafts: PendingDraft[] } {
  const raw = storage.readRaw(key);
  assert.ok(raw !== null, "expected stored envelope");
  return JSON.parse(raw);
}

describe("constants, options, and stored shape", () => {
  it("exposes spike constants", () => {
    assert.equal(DRAFT_STORAGE_KEY, "@verdant/quick-insert-spike/drafts/v1");
    assert.equal(DRAFT_STATE_VERSION, 1);
    assert.equal(DEFAULT_DRAFT_TTL_MS, 15 * MINUTE);
    assert.equal(DEFAULT_REPOST_WINDOW_MS, 10 * 1000);
  });

  it("rejects invalid ttlMs and repostWindowMs", () => {
    const base = { storage: new MemoryDraftStorage(), now: () => T0, generateId: () => "id" };
    assert.throws(() => new DraftStore({ ...base, ttlMs: 0 }), RangeError);
    assert.throws(() => new DraftStore({ ...base, ttlMs: -1 }), RangeError);
    assert.throws(() => new DraftStore({ ...base, ttlMs: Number.NaN }), RangeError);
    assert.throws(() => new DraftStore({ ...base, repostWindowMs: -1 }), RangeError);
    assert.throws(
      () => new DraftStore({ ...base, repostWindowMs: Number.POSITIVE_INFINITY }),
      RangeError,
    );
  });

  it("creates a draft with structured fields, hashes, and a versioned envelope", async () => {
    const { store, storage, storageKey } = makeHarness();
    const input = candidate({ postTime: T0 - 5_000 });
    const result = await store.ingest(input);

    assert.equal(result.status, "created");
    assert.equal(result.shouldPostOrUpdateNotification, true);
    if (result.status !== "created") return;

    const draft = result.draft;
    assert.equal(draft.id, "draft-1");
    assert.equal(draft.pkg, input.pkg);
    assert.equal(draft.postTime, input.postTime);
    assert.equal(draft.transactionDate, input.postTime);
    assert.equal(draft.type, "expense");
    assert.equal(draft.amount, 25_000);
    assert.equal(draft.merchant, "Kopi Synthetics");
    assert.equal(draft.templateId, input.templateId);
    assert.equal(draft.createdAt, T0);
    assert.equal(draft.updatedAt, T0);
    assert.equal(draft.expiresAt, T0 + DEFAULT_DRAFT_TTL_MS);
    assert.equal(draft.groupKeyHash, null);
    assert.equal(
      draft.notificationKeyHash,
      computeLocalHash("verdant.quick-insert.notificationKey.v1", input.pkg, input.notificationKey),
    );
    assert.equal(draft.dedupeHash, computeDedupeHash(input));
    assert.match(draft.notificationKeyHash, /^[0-9a-f]{16}$/);
    assert.match(draft.dedupeHash, /^[0-9a-f]{16}$/);

    const envelope = readEnvelope(storage, storageKey);
    assert.equal(envelope.version, 1);
    assert.deepEqual(envelope.drafts, [draft]);
    assert.deepEqual(await store.list(), [draft]);
    assert.deepEqual(await store.get("draft-1"), draft);

    // Returned objects are copies, never shared mutable references.
    const listed = await store.list();
    listed[0].amount = 1;
    const fetched = await store.get("draft-1");
    assert.equal(fetched?.amount, 25_000);
  });

  it("accepts a Task 2 ParsedDraft plus key metadata structurally", async () => {
    const parsed = parseNotification(
      "com.example.synthbank",
      "Payment",
      "Pembayaran Rp25.000 di Kopi Synthetics berhasil",
      T0 - 1000,
    );
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;

    const { store } = makeHarness();
    const result = await store.ingest({
      ...parsed,
      notificationKey: "0|com.example.synthbank|700|1|10123",
    });
    assert.equal(result.status, "created");
    if (result.status === "created") {
      assert.equal(result.draft.amount, parsed.amount);
      assert.equal(result.draft.merchant, parsed.merchant);
      assert.equal(result.draft.templateId, parsed.templateId);
      assert.equal(result.draft.transactionDate, parsed.transactionDate);
    }
  });

  it("allows custom storageKey and custom ttlMs/repostWindowMs", async () => {
    const { store, storage } = makeHarness({ storageKey: "spike/custom", ttlMs: 5000 });
    const result = await store.ingest(candidate());
    assert.equal(result.status, "created");
    if (result.status === "created") assert.equal(result.draft.expiresAt, T0 + 5000);
    assert.equal(readEnvelope(storage, "spike/custom").version, 1);
    assert.equal(storage.readRaw(DRAFT_STORAGE_KEY), null);
  });
});

describe("ingest precedence", () => {
  it("updates in place on the same notificationKey, preserving id/createdAt and extending TTL", async () => {
    const { store, setNow } = makeHarness();
    const first = await store.ingest(candidate());
    assert.equal(first.status, "created");
    if (first.status !== "created") return;

    setNow(T0 + 60_000);
    const updated = await store.ingest(
      candidate({
        postTime: T0 + 59_000,
        type: "income",
        amount: 99_000,
        merchant: "Refund Synthetics",
        templateId: "synthbank/id-refund/credit:body-di",
        groupKey: "grp-1",
      }),
    );

    assert.equal(updated.status, "updated");
    assert.equal(updated.shouldPostOrUpdateNotification, true);
    if (updated.status !== "updated") return;

    assert.equal(updated.draft.id, first.draft.id);
    assert.equal(updated.draft.createdAt, first.draft.createdAt);
    assert.equal(updated.draft.updatedAt, T0 + 60_000);
    assert.equal(updated.draft.expiresAt, T0 + 60_000 + DEFAULT_DRAFT_TTL_MS);
    assert.equal(updated.draft.postTime, T0 + 59_000);
    assert.equal(updated.draft.transactionDate, T0 + 59_000);
    assert.equal(updated.draft.type, "income");
    assert.equal(updated.draft.amount, 99_000);
    assert.equal(updated.draft.merchant, "Refund Synthetics");
    assert.equal(updated.draft.templateId, "synthbank/id-refund/credit:body-di");
    assert.notEqual(updated.draft.groupKeyHash, null);
    assert.deepEqual(await store.list(), [updated.draft]);
  });

  it("dedupes reposts within 5s and creates a fresh draft after 11s", async () => {
    const { store, setNow } = makeHarness();
    const first = await store.ingest(candidate());
    assert.equal(first.status, "created");

    const repost = candidate({
      notificationKey: "0|com.example.synthbank|9999|42|10123",
      postTime: T0 + 5_000,
    });
    setNow(T0 + 5_000);
    const deduped = await store.ingest(repost);
    assert.equal(deduped.status, "deduped");
    assert.equal(deduped.shouldPostOrUpdateNotification, false);
    if (deduped.status === "deduped") assert.equal(deduped.reason, "repost_window");
    assert.equal((await store.list()).length, 1);

    setNow(T0 + 11_000);
    const later = await store.ingest({ ...repost, postTime: T0 + 11_000 });
    assert.equal(later.status, "created");
    assert.equal((await store.list()).length, 2);
  });

  it("measures the repost window from updatedAt, not createdAt", async () => {
    const { store, setNow } = makeHarness();
    await store.ingest(candidate());
    setNow(T0 + 3_000);
    const updated = await store.ingest(candidate({ amount: 26_000 }));
    assert.equal(updated.status, "updated");

    setNow(T0 + 8_000); // 5s after updatedAt, 8s after createdAt
    const repost = await store.ingest(candidate({ notificationKey: "other-key", amount: 26_000 }));
    assert.equal(repost.status, "deduped");
    if (repost.status === "deduped") assert.equal(repost.reason, "repost_window");

    setNow(T0 + 14_000); // 11s after updatedAt
    const fresh = await store.ingest(candidate({ notificationKey: "other-key", amount: 26_000 }));
    assert.equal(fresh.status, "created");
  });

  it("collapses a group to one draft, dedupes summaries, and never refreshes TTL on dedupe", async () => {
    const { store, setNow } = makeHarness();
    const group = "0|com.example.synthbank|group-42";

    setNow(T0);
    const first = await store.ingest(candidate({ notificationKey: "key-a", groupKey: group }));
    assert.equal(first.status, "created");
    if (first.status !== "created") return;

    setNow(T0 + 60_000);
    const second = await store.ingest(
      candidate({ notificationKey: "key-b", groupKey: group, amount: 40_000 }),
    );
    const third = await store.ingest(
      candidate({ notificationKey: "key-c", groupKey: group, amount: 50_000 }),
    );
    assert.equal(second.status, "deduped");
    assert.equal(third.status, "deduped");
    if (second.status === "deduped") assert.equal(second.reason, "group_key");
    if (third.status === "deduped") assert.equal(third.reason, "group_key");

    const summary = await store.ingest(
      candidate({ notificationKey: "key-summary", groupKey: group, isGroupSummary: true }),
    );
    assert.equal(summary.status, "deduped");
    assert.equal(summary.shouldPostOrUpdateNotification, false);
    if (summary.status === "deduped") {
      assert.equal(summary.reason, "group_summary");
      assert.deepEqual(summary.draft, first.draft);
    }

    const list = await store.list();
    assert.equal(list.length, 1);
    assert.deepEqual(list[0], first.draft);
    assert.equal(list[0].updatedAt, T0);
    assert.equal(list[0].expiresAt, T0 + DEFAULT_DRAFT_TTL_MS);

    // Group keys are scoped by package.
    const otherPkg = await store.ingest(
      candidate({ pkg: "com.example.otherbank", notificationKey: "other-key", groupKey: group }),
    );
    assert.equal(otherPkg.status, "created");
  });

  it("ignores orphan group summaries and persists nothing", async () => {
    const { store, storage, storageKey } = makeHarness();
    const result = await store.ingest(candidate({ groupKey: "grp-missing", isGroupSummary: true }));
    assert.deepEqual(result, {
      status: "ignored",
      shouldPostOrUpdateNotification: false,
      reason: "orphan_group_summary",
    });
    assert.equal(storage.readRaw(storageKey), null);
    assert.deepEqual(await store.list(), []);
  });
});

describe("TTL and lifecycle", () => {
  it("expires drafts at the exact 15-minute boundary", async () => {
    const { store, storage, setNow } = makeHarness();
    const result = await store.ingest(candidate());
    assert.equal(result.status, "created");
    if (result.status !== "created") return;
    const id = result.draft.id;

    setNow(result.draft.expiresAt - 1);
    assert.deepEqual(await store.list(), [result.draft]);
    assert.deepEqual(await store.get(id), result.draft);

    setNow(result.draft.expiresAt);
    assert.deepEqual(await store.list(), []);
    assert.equal(await store.get(id), null);
    assert.equal(await store.consume(id), null);
    assert.deepEqual(await store.cleanupExpired(), [result.draft]);
    assert.deepEqual(readEnvelope(storage).drafts, []);
  });

  it("consume, ignore, and dismiss each remove only the target and return its record", async () => {
    const { store } = makeHarness();
    const a = await store.ingest(candidate({ notificationKey: "key-a", amount: 10_000 }));
    const b = await store.ingest(candidate({ notificationKey: "key-b", amount: 20_000 }));
    const c = await store.ingest(candidate({ notificationKey: "key-c", amount: 30_000 }));
    assert.equal(a.status, "created");
    assert.equal(b.status, "created");
    assert.equal(c.status, "created");
    if (a.status !== "created" || b.status !== "created" || c.status !== "created") return;

    assert.deepEqual(await store.consume(a.draft.id), a.draft);
    assert.equal(await store.consume(a.draft.id), null);
    assert.deepEqual(await store.ignore(b.draft.id), b.draft);
    assert.equal(await store.ignore("unknown-id"), null);
    assert.deepEqual(await store.dismiss(c.draft.id), c.draft);
    assert.equal(await store.dismiss("unknown-id"), null);
    assert.deepEqual(await store.list(), []);
  });

  it("clearAll removes every draft and returns them", async () => {
    const { store, storage, storageKey } = makeHarness();
    const first = await store.ingest(candidate({ notificationKey: "key-1", amount: 10_000 }));
    const second = await store.ingest(candidate({ notificationKey: "key-2", amount: 20_000 }));
    assert.equal(first.status, "created");
    assert.equal(second.status, "created");

    const removed = await store.clearAll();
    assert.equal(removed.length, 2);
    assert.deepEqual(removed, [
      first.status === "created" ? first.draft : null,
      second.status === "created" ? second.draft : null,
    ]);
    assert.deepEqual(await store.list(), []);
    assert.deepEqual(readEnvelope(storage, storageKey), { version: 1, drafts: [] });
  });

  it("cleanupOrphans keeps active IDs and drops everything else", async () => {
    const { store, storage, setNow } = makeHarness();
    const a = await store.ingest(candidate({ notificationKey: "key-a", amount: 10_000 }));
    const b = await store.ingest(candidate({ notificationKey: "key-b", amount: 20_000 }));
    const c = await store.ingest(candidate({ notificationKey: "key-c", amount: 30_000 }));
    assert.equal(a.status, "created");
    assert.equal(b.status, "created");
    assert.equal(c.status, "created");
    if (a.status !== "created" || b.status !== "created" || c.status !== "created") return;

    const removed = await store.cleanupOrphans(new Set([b.draft.id]));
    assert.deepEqual(removed, [a.draft, c.draft]);
    assert.deepEqual(await store.list(), [b.draft]);

    assert.deepEqual(await store.cleanupOrphans(new Set()), [b.draft]);
    assert.deepEqual(await store.list(), []);

    // Expired drafts are pruned before orphan cleanup as well.
    const d = await store.ingest(candidate({ notificationKey: "key-d", amount: 40_000 }));
    assert.equal(d.status, "created");
    setNow(T0 + DEFAULT_DRAFT_TTL_MS);
    assert.deepEqual(await store.cleanupOrphans(new Set()), []);
    assert.deepEqual(readEnvelope(storage).drafts, []);
  });
});

describe("validation, concurrency, corruption, and privacy", () => {
  it("ignores invalid candidates without writing to storage", async () => {
    const { store, storage, storageKey } = makeHarness();
    const invalid: DraftStoreCandidate[] = [
      candidate({ pkg: "" }),
      candidate({ pkg: "   " }),
      candidate({ templateId: "" }),
      candidate({ notificationKey: "" }),
      candidate({ merchant: "" }),
      candidate({ type: "transfer" as DraftStoreCandidate["type"] }),
      candidate({ amount: 0 }),
      candidate({ amount: -5 }),
      candidate({ amount: 12.5 }),
      candidate({ amount: Number.NaN }),
      candidate({ amount: Number.POSITIVE_INFINITY }),
      candidate({ postTime: Number.NaN }),
      candidate({ postTime: Number.POSITIVE_INFINITY }),
      candidate({ groupKey: 123 as unknown as string }),
      candidate({ isGroupSummary: "yes" as unknown as boolean }),
    ];
    for (const input of invalid) {
      assert.deepEqual(await store.ingest(input), {
        status: "ignored",
        shouldPostOrUpdateNotification: false,
        reason: "invalid_input",
      });
    }
    assert.equal(storage.readRaw(storageKey), null);
  });

  it("serializes a concurrent burst of creates, reposts, updates, and ignored summaries", async () => {
    const { store } = makeHarness();
    const creates: DraftStoreCandidate[] = Array.from({ length: 44 }, (_, i) =>
      candidate({
        notificationKey: `key-A-${i}`,
        amount: 10_000 + i,
        merchant: `Merchant ${i}`,
        postTime: T0 - 1000 + i,
      }),
    );
    const reposts: DraftStoreCandidate[] = creates.slice(10).map((c, i) => ({
      ...c,
      notificationKey: `key-repost-${i}`,
    }));
    const updates: DraftStoreCandidate[] = creates.slice(0, 10).map((c) => ({
      ...c,
      amount: c.amount + 1_000,
    }));
    const summaries: DraftStoreCandidate[] = Array.from({ length: 10 }, (_, i) =>
      candidate({
        notificationKey: `key-summary-${i}`,
        groupKey: `grp-${i}`,
        isGroupSummary: true,
      }),
    );

    const results = await Promise.all(
      [...creates, ...reposts, ...updates, ...summaries].map((c) => store.ingest(c)),
    );
    assert.equal(results.filter((r) => r.status === "created").length, 44);
    assert.equal(results.filter((r) => r.status === "deduped").length, 34);
    assert.equal(results.filter((r) => r.status === "updated").length, 10);
    assert.equal(results.filter((r) => r.status === "ignored").length, 10);

    const drafts = await store.list();
    assert.equal(drafts.length, 44);
    assert.deepEqual(
      drafts.map((d) => d.id),
      Array.from({ length: 44 }, (_, i) => `draft-${i + 1}`),
    );
    for (let i = 0; i < 10; i += 1) {
      assert.equal(drafts[i].amount, 11_000 + i, `update for draft-${i + 1} lost`);
    }
  });

  it("fails safe on corrupt, wrong-version, and malformed stored envelopes", async () => {
    const { store, storage, storageKey } = makeHarness();
    const payloads = [
      "{not-json",
      "",
      "null",
      "[]",
      JSON.stringify({ version: DRAFT_STATE_VERSION + 1, drafts: [] }),
      JSON.stringify({ version: DRAFT_STATE_VERSION, drafts: "wrong" }),
      JSON.stringify({ version: DRAFT_STATE_VERSION, drafts: [{ id: "bad" }, null, 7] }),
    ];
    for (const payload of payloads) {
      await storage.setItem(storageKey, payload);
      assert.deepEqual(await store.list(), [], `payload: ${payload}`);
      assert.equal(await store.get("bad"), null);
      assert.deepEqual(await store.cleanupExpired(), []);
    }

    // Next valid write overwrites the corrupt state cleanly.
    const created = await store.ingest(candidate());
    assert.equal(created.status, "created");
    assert.equal(readEnvelope(storage, storageKey).drafts.length, 1);
  });

  it("filters structurally invalid or raw-field-carrying draft records on read", async () => {
    const { store, storage, storageKey } = makeHarness();
    const valid = await store.ingest(candidate());
    assert.equal(valid.status, "created");
    if (valid.status !== "created") return;

    const dirty = {
      version: 1,
      drafts: [
        valid.draft,
        { ...valid.draft, id: "has-raw-key", notificationKey: "SECRET_RAW_KEY" },
        { ...valid.draft, id: "has-title", title: "SECRET_TITLE" },
        { ...valid.draft, id: "bad-hash", dedupeHash: "not-hex" },
      ],
    };
    await storage.setItem(storageKey, JSON.stringify(dirty));
    assert.deepEqual(await store.list(), [valid.draft]);
  });

  it("does not poison the serialization queue when storage rejects", async () => {
    let failNext = true;
    const inner = new MemoryDraftStorage();
    const flaky = {
      getItem: (key: string) => inner.getItem(key),
      setItem: (key: string, value: string) => {
        if (failNext) {
          failNext = false;
          return Promise.reject(new Error("transient storage failure"));
        }
        return inner.setItem(key, value);
      },
      removeItem: (key: string) => inner.removeItem(key),
    };
    const store = new DraftStore({ storage: flaky, now: () => T0, generateId: () => "id-1" });
    await assert.rejects(() => store.ingest(candidate()), /transient storage failure/);
    const next = await store.ingest(candidate());
    assert.equal(next.status, "created");
    assert.equal((await store.list()).length, 1);
  });

  it("persists only hashes and structured fields, never raw keys or title/text", async () => {
    const rawNotificationKey = "0|com.example.synthbank|TOP_SECRET_KEY|42|10123";
    const rawGroupKey = "TOP_SECRET_GROUP_KEY";
    const rawTitle = "TOP_SECRET_NOTIFICATION_TITLE";
    const rawBody = "TOP_SECRET_NOTIFICATION_BODY";
    const { store, storage, storageKey } = makeHarness();

    const withRaw = {
      ...candidate({ notificationKey: rawNotificationKey, groupKey: rawGroupKey }),
      title: rawTitle,
      text: rawBody,
    } as DraftStoreCandidate;
    const result = await store.ingest(withRaw);
    assert.equal(result.status, "created");

    const raw = storage.readRaw(storageKey);
    assert.ok(raw !== null);
    for (const secret of [rawNotificationKey, rawGroupKey, rawTitle, rawBody]) {
      assert.equal(raw.includes(secret), false, `raw payload leaked: ${secret}`);
    }
    for (const forbidden of ["notificationKey", "groupKey", "title", "text", "body"]) {
      assert.equal(new RegExp(`"${forbidden}"`).test(raw), false, `forbidden field: ${forbidden}`);
    }
    const parsed = JSON.parse(raw);
    assert.equal(parsed.version, 1);
    assert.equal(parsed.drafts.length, 1);
    assert.equal(parsed.drafts[0].transactionDate, parsed.drafts[0].postTime);
    assert.match(parsed.drafts[0].notificationKeyHash, /^[0-9a-f]{16}$/);
    assert.match(parsed.drafts[0].groupKeyHash, /^[0-9a-f]{16}$/);
    assert.match(parsed.drafts[0].dedupeHash, /^[0-9a-f]{16}$/);
  });
});

describe("hash normalization and domain/package separation", () => {
  it("normalizes merchant case, whitespace, and amount/type identity", async () => {
    const { store } = makeHarness();
    const spaced = candidate({ merchant: "  Alpha   Mart  " });
    const normalized = {
      pkg: spaced.pkg,
      type: spaced.type,
      amount: spaced.amount,
      merchant: "ALPHA MART",
    };

    assert.equal(normalizeMerchant(spaced.merchant), "alpha mart");
    assert.equal(computeDedupeHash(normalized), computeDedupeHash(spaced));

    const first = await store.ingest(spaced);
    assert.equal(first.status, "created");
    if (first.status === "created") assert.equal(first.draft.merchant, "Alpha Mart");

    const second = await store.ingest(
      candidate({ merchant: "alpha mart", notificationKey: "other" }),
    );
    assert.equal(second.status, "deduped");
    if (second.status === "deduped") assert.equal(second.reason, "repost_window");
  });

  it("separates dedupe identity by domain, package, type, and amount", () => {
    const base = {
      pkg: "com.example.one",
      type: "expense" as const,
      amount: 10_000,
      merchant: "Shop",
    };
    const hash = computeDedupeHash(base);
    assert.equal(hash, computeDedupeHash({ ...base, merchant: "  SHOP " }));
    assert.notEqual(hash, computeDedupeHash({ ...base, pkg: "com.example.two" }));
    assert.notEqual(hash, computeDedupeHash({ ...base, type: "income" }));
    assert.notEqual(hash, computeDedupeHash({ ...base, amount: 10_001 }));
    assert.notEqual(computeLocalHash("domain-a", "value"), computeLocalHash("value", "domain-a"));
    assert.notEqual(
      computeLocalHash("verdant.quick-insert.notificationKey.v1", base.pkg, "SAME_KEY"),
      computeLocalHash("verdant.quick-insert.notificationKey.v1", "com.example.two", "SAME_KEY"),
    );
  });
});
