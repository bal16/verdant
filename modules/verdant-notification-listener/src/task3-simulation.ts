/**
 * Offline measured-behavior harness for Task 3 (draft store, own notification,
 * wallet mapping stub).
 *
 * Usage: pnpm exec tsx modules/verdant-notification-listener/src/task3-simulation.ts
 *
 * Synthetic data only, fixed injected clock/ID generator, in-memory storage.
 * No file writes, no DB, no network, no logging of raw notification title/text,
 * no wall-clock reads, and no randomness. Prints a deterministic report to
 * stdout and exits 1 if any assertion fails.
 */
import { notificationCorpus } from "./corpus";
import {
  DEFAULT_DRAFT_TTL_MS,
  DEFAULT_REPOST_WINDOW_MS,
  DRAFT_STORAGE_KEY,
  DraftStore,
  type DraftStoreCandidate,
  type IngestResult,
  MemoryDraftStorage,
  type PendingDraft,
} from "./draft-store";
import {
  buildOwnNotificationPayload,
  computeNotificationId,
  notificationModeForIngest,
  OWN_NOTIFICATION_ACTION_IGNORE,
  OWN_NOTIFICATION_BODY,
  OWN_NOTIFICATION_CHANNEL,
  OWN_NOTIFICATION_CHANNEL_ID,
  OWN_NOTIFICATION_PENDING_INTENT_FLAGS,
  OWN_NOTIFICATION_TARGET,
  OWN_NOTIFICATION_TITLE,
  OWN_NOTIFICATION_VISIBILITY,
  type OwnNotificationMode,
  type OwnNotificationPayload,
} from "./own-notification";
import { parseNotification } from "./parser";
import type { CorpusCase } from "./types";
import { resolveFormDefaults } from "./wallet-mapping";

const T0 = 1_800_000_000_000;
const CORPUS_PACKAGES = [
  "id.spike.bankalpha",
  "id.spike.bankbeta",
  "id.spike.ewalletgamma",
  "id.spike.ewalletdelta",
];

let totalFailures = 0;

function check(condition: boolean, label: string): boolean {
  if (!condition) {
    totalFailures += 1;
    console.log(`FAIL: ${label}`);
  }
  return condition;
}

function checkEq(actual: unknown, expected: unknown, label: string): void {
  check(actual === expected, `${label} (expected ${String(expected)}, got ${String(actual)})`);
}

type PosterCommand = {
  type: "post" | "update" | "cancel";
  notificationId: number;
  draftId: string;
};

/** Minimal poster recorder: applies post/update/cancel commands, no Android I/O. */
class FakeNotificationPoster {
  readonly commands: PosterCommand[] = [];
  readonly active = new Set<number>();

  apply(draftId: string, mode: OwnNotificationMode | null): void {
    if (mode === null) return;
    const payload = buildOwnNotificationPayload(draftId, { mode });
    this.commands.push({ type: mode, notificationId: payload.notificationId, draftId });
    this.active.add(payload.notificationId);
  }

  cancel(draftId: string): void {
    const notificationId = computeNotificationId(draftId);
    this.commands.push({ type: "cancel", notificationId, draftId });
    this.active.delete(notificationId);
  }

  cancelMany(draftIds: readonly string[]): void {
    for (const draftId of draftIds) this.cancel(draftId);
  }

  count(type: PosterCommand["type"]): number {
    return this.commands.filter((c) => c.type === type).length;
  }
}

type Harness = {
  store: DraftStore;
  storage: MemoryDraftStorage;
  storageKey: string;
  setNow: (value: number) => void;
  poster: FakeNotificationPoster;
};

function makeHarness(prefix: string, startNow = T0): Harness {
  let clock = startNow;
  let sequence = 0;
  const storage = new MemoryDraftStorage();
  const storageKey = DRAFT_STORAGE_KEY;
  const store = new DraftStore({
    storage,
    now: () => clock,
    generateId: () => `${prefix}-draft-${++sequence}`,
  });
  return {
    store,
    storage,
    storageKey,
    setNow: (value: number) => {
      clock = value;
    },
    poster: new FakeNotificationPoster(),
  };
}

function syntheticCandidate(
  i: number,
  overrides: Partial<DraftStoreCandidate> = {},
): DraftStoreCandidate {
  return {
    pkg: CORPUS_PACKAGES[i % CORPUS_PACKAGES.length],
    postTime: T0 - 1000 + i,
    type: "expense",
    amount: 10_000 + i,
    merchant: `Burst Merchant ${i}`,
    templateId: "spike/burst/debit:body-di",
    notificationKey: `sim-burst-key-${i}`,
    ...overrides,
  };
}

function auditOwnNotificationPayload(
  payload: OwnNotificationPayload,
  sentinels: readonly string[],
  label: string,
): void {
  const intents = [
    payload.contentIntent,
    payload.deleteIntent,
    ...payload.actions.map((a) => a.pendingIntent),
  ];
  checkEq(payload.channelId, OWN_NOTIFICATION_CHANNEL_ID, `${label} channelId`);
  checkEq(payload.title, OWN_NOTIFICATION_TITLE, `${label} generic title`);
  checkEq(payload.body, OWN_NOTIFICATION_BODY, `${label} generic body`);
  checkEq(payload.visibility, OWN_NOTIFICATION_VISIBILITY, `${label} visibility`);
  checkEq(payload.autoCancel, true, `${label} autoCancel`);
  checkEq(payload.ongoing, false, `${label} ongoing`);
  checkEq(OWN_NOTIFICATION_CHANNEL.sound, null, `${label} channel sound`);
  checkEq(OWN_NOTIFICATION_CHANNEL.vibration, false, `${label} channel vibration`);
  checkEq(OWN_NOTIFICATION_CHANNEL.lockscreenVisibility, "secret", `${label} channel lockscreen`);
  checkEq(payload.actions.length, 1, `${label} action count`);
  checkEq(payload.actions[0].actionId, "ignore", `${label} action id`);
  checkEq(payload.actions[0].title, "Ignore", `${label} action title`);
  checkEq(
    payload.actions[0].actionString,
    OWN_NOTIFICATION_ACTION_IGNORE,
    `${label} ignore action string`,
  );
  checkEq(
    /save|auto.?save/i.test(JSON.stringify(payload.actions)),
    false,
    `${label} no save action`,
  );
  checkEq(payload.contentIntent.kind, "activity", `${label} content kind`);
  checkEq(
    payload.contentIntent.className,
    OWN_NOTIFICATION_TARGET.activityClass,
    `${label} content class`,
  );
  checkEq(payload.deleteIntent.kind, "broadcast", `${label} delete kind`);
  checkEq(
    payload.deleteIntent.className,
    OWN_NOTIFICATION_TARGET.receiverClass,
    `${label} delete class`,
  );
  checkEq(
    payload.actions[0].pendingIntent.className,
    OWN_NOTIFICATION_TARGET.receiverClass,
    `${label} ignore receiver`,
  );

  const serialized = JSON.stringify(payload);
  for (const key of ["amount", "merchant", "notificationKey", "groupKey", "dataUri"]) {
    checkEq(serialized.includes(`"${key}"`), false, `${label} forbidden key ${key}`);
  }
  checkEq(serialized.includes("FLAG_MUTABLE"), false, `${label} no mutable PendingIntent flag`);
  checkEq(payload.extras.draftId, payload.contentIntent.extras.draftId, `${label} draftId match`);
  for (const intent of intents) {
    checkEq(intent.packageName, OWN_NOTIFICATION_TARGET.packageName, `${label} explicit package`);
    checkEq(intent.flags.includes("FLAG_IMMUTABLE"), true, `${label} immutable flag`);
    checkEq(intent.flags.includes("FLAG_UPDATE_CURRENT"), true, `${label} update-current flag`);
    checkEq(
      [...intent.flags].sort().join(","),
      [...OWN_NOTIFICATION_PENDING_INTENT_FLAGS].sort().join(","),
      `${label} exact flags`,
    );
    checkEq(JSON.stringify(Object.keys(intent.extras)), '["draftId"]', `${label} extras keys`);
  }
  checkEq(
    JSON.stringify(Object.keys(payload.extras)),
    '["draftId"]',
    `${label} top-level extras keys`,
  );
  for (const sentinel of sentinels) {
    if (sentinel.length > 0) {
      checkEq(serialized.includes(sentinel), false, `${label} payload leaked a sensitive sentinel`);
    }
  }
}

function section(title: string): void {
  console.log("");
  console.log(title);
  console.log("-".repeat(72));
}

async function simulate(): Promise<void> {
  console.log("Task 3 offline simulation report (synthetic data only, fixed clock)");
  console.log("=".repeat(72));
  console.log(
    `TTL=${DEFAULT_DRAFT_TTL_MS}ms repostWindow=${DEFAULT_REPOST_WINDOW_MS}ms ` +
      `corpus=${notificationCorpus.length} cases`,
  );

  // 1. Task 2 parser -> draft store pipeline on all 44 positive / 36 negative cases.
  section("1. Parser -> store pipeline (frozen corpus v1.0)");
  const positives = notificationCorpus.filter((c) => c.split === "positive");
  const negatives = notificationCorpus.filter((c) => c.split === "negative");
  const corpusHarness = makeHarness("corpus", T0);
  const corpusDrafts: Array<{ draft: PendingDraft; c: CorpusCase }> = [];
  let parseAccepted = 0;
  let expectedFieldMatches = 0;

  for (let i = 0; i < positives.length; i += 1) {
    const c = positives[i];
    corpusHarness.setNow(T0 + i * (DEFAULT_REPOST_WINDOW_MS + 1));
    const parsed = parseNotification(c.pkg, c.title, c.text, c.postTime);
    if (!parsed.ok) {
      check(false, `${c.id} parsed as draft`);
      continue;
    }
    parseAccepted += 1;
    if (c.expected.kind === "draft") {
      const fieldsMatch =
        parsed.amount === c.expected.amount &&
        parsed.type === c.expected.type &&
        parsed.merchant === c.expected.merchant &&
        parsed.transactionDate === c.postTime;
      expectedFieldMatches += Number(fieldsMatch);
      check(fieldsMatch, `${c.id} parsed fields exact`);
    }
    const result = await corpusHarness.store.ingest({
      ...parsed,
      notificationKey: `sim-${c.id}`,
    });
    checkEq(result.status, "created", `${c.id} ingest created`);
    if (result.status !== "created" && result.status !== "updated") continue;
    corpusHarness.poster.apply(result.draft.id, notificationModeForIngest(result));
    corpusDrafts.push({ draft: result.draft, c });
  }

  let negativeAbstentions = 0;
  for (const c of negatives) {
    const parsed = parseNotification(c.pkg, c.title, c.text, c.postTime);
    if (check(!parsed.ok, `${c.id} abstained`)) negativeAbstentions += 1;
  }
  const corpusList = await corpusHarness.store.list();
  checkEq(corpusDrafts.length, 44, "corpus drafts accepted");
  checkEq(corpusList.length, 44, "corpus drafts in store");
  checkEq(corpusHarness.poster.count("post"), 44, "corpus post commands");
  console.log(`Parse accepted:               ${parseAccepted}/${positives.length}`);
  console.log(`Exact structured fields:      ${expectedFieldMatches}/${positives.length}`);
  console.log(`Drafts created (unique keys): ${corpusDrafts.length}/${positives.length}`);
  console.log(`Negative abstentions:         ${negativeAbstentions}/${negatives.length}`);
  console.log(`Own notifications posted:     ${corpusHarness.poster.count("post")}`);

  // 2. Own-notification contract audit over all 44 corpus-derived drafts.
  section("2. Own-notification contract audit (44 corpus-derived drafts)");
  const auditFailuresBefore = totalFailures;
  for (const { draft, c } of corpusDrafts) {
    const post = buildOwnNotificationPayload(draft.id, { mode: "post" });
    const update = buildOwnNotificationPayload(draft.id, { mode: "update" });
    checkEq(post.notificationId, update.notificationId, `${c.id} stable notificationId`);
    checkEq(post.onlyAlertOnce, false, `${c.id} post onlyAlertOnce`);
    checkEq(update.onlyAlertOnce, true, `${c.id} update onlyAlertOnce`);
    checkEq(
      post.notificationId === computeNotificationId(draft.id),
      true,
      `${c.id} notificationId derivation`,
    );
    const sentinels = [
      draft.merchant,
      String(draft.amount),
      c.title,
      c.text,
      c.expected.kind === "draft" ? c.expected.merchant : "",
    ];
    auditOwnNotificationPayload(post, sentinels, c.id);
  }
  console.log(`Drafts audited:               ${corpusDrafts.length}`);
  console.log(`Contract violations:          ${totalFailures - auditFailuresBefore}`);

  // 3. Burst concurrency: 44 creates then 44 updates via Promise.all.
  section("3. Burst concurrency (44 creates + 44 updates via Promise.all)");
  const burst = makeHarness("burst", T0);
  const createInputs = Array.from({ length: 44 }, (_, i) => syntheticCandidate(i));
  const createResults = await Promise.all(createInputs.map((c) => burst.store.ingest(c)));
  const createdCount = createResults.filter((r) => r.status === "created").length;
  const createModes = createResults.map((r) => notificationModeForIngest(r));
  const createdIds = createResults.map((r) =>
    r.status === "created" || r.status === "updated" ? r.draft.id : "",
  );
  const createPosts = createModes.filter((m) => m === "post").length;
  for (let i = 0; i < createResults.length; i += 1) {
    const r: IngestResult = createResults[i];
    const draftId = r.status === "created" || r.status === "updated" ? r.draft.id : "";
    burst.poster.apply(draftId, notificationModeForIngest(r));
  }
  checkEq(createdCount, 44, "burst created count");
  checkEq(createPosts, 44, "burst post modes");
  checkEq(new Set(createdIds).size, 44, "burst unique draft IDs");
  checkEq((await burst.store.list()).length, 44, "burst drafts after creates");
  checkEq(burst.poster.count("post"), 44, "burst post commands");

  burst.setNow(T0 + 1);
  const updateInputs = createInputs.map((c) => ({
    ...c,
    amount: c.amount + 1_000,
    merchant: `Updated ${c.merchant}`,
  }));
  const updateResults = await Promise.all(updateInputs.map((c) => burst.store.ingest(c)));
  const updatedCount = updateResults.filter((r) => r.status === "updated").length;
  const updateModes = updateResults.map((r) => notificationModeForIngest(r));
  const updatedIds = updateResults.map((r) =>
    r.status === "created" || r.status === "updated" ? r.draft.id : "",
  );
  for (let i = 0; i < updateResults.length; i += 1) {
    const r: IngestResult = updateResults[i];
    const draftId = r.status === "created" || r.status === "updated" ? r.draft.id : "";
    burst.poster.apply(draftId, notificationModeForIngest(r));
  }
  checkEq(updatedCount, 44, "burst updated count");
  checkEq(updateModes.filter((m) => m === "update").length, 44, "burst update modes");
  checkEq(updatedIds.join(","), createdIds.join(","), "burst update preserved IDs");
  checkEq((await burst.store.list()).length, 44, "burst drafts after updates (no duplicates)");
  checkEq(burst.poster.count("update"), 44, "burst update commands");
  console.log(`Concurrent creates:           ${createdCount}/44 (post modes ${createPosts}/44)`);
  console.log(
    `Concurrent updates:           ${updatedCount}/44 (update modes ${updateModes.filter((m) => m === "update").length}/44)`,
  );
  console.log(`Drafts lost / duplicated:     0 / 0`);

  // 4. Same notificationKey update.
  section("4. Same notificationKey update");
  const keyHarness = makeHarness("samekey", T0);
  const first = await keyHarness.store.ingest(syntheticCandidate(0));
  checkEq(first.status, "created", "same-key initial create");
  if (first.status !== "created") return;
  keyHarness.poster.apply(first.draft.id, notificationModeForIngest(first));
  const firstNotificationId = computeNotificationId(first.draft.id);
  keyHarness.setNow(T0 + 60_000);
  const second = await keyHarness.store.ingest(
    syntheticCandidate(0, {
      type: "income",
      amount: 99_000,
      merchant: "Updated Same Key Merchant",
      postTime: T0 + 59_000,
    }),
  );
  checkEq(second.status, "updated", "same-key update status");
  if (second.status !== "updated") return;
  keyHarness.poster.apply(second.draft.id, notificationModeForIngest(second));
  checkEq(second.draft.id, first.draft.id, "same-key preserves id");
  checkEq(second.draft.createdAt, first.draft.createdAt, "same-key preserves createdAt");
  checkEq(second.draft.amount, 99_000, "same-key updated amount");
  checkEq(second.draft.merchant, "Updated Same Key Merchant", "same-key updated merchant");
  checkEq(second.draft.expiresAt, T0 + 60_000 + DEFAULT_DRAFT_TTL_MS, "same-key extends TTL");
  checkEq((await keyHarness.store.list()).length, 1, "same-key single draft");
  checkEq(
    computeNotificationId(second.draft.id),
    firstNotificationId,
    "same-key stable notificationId",
  );
  checkEq(keyHarness.poster.active.size, 1, "same-key poster active count");
  console.log(`Drafts: 1 | id preserved: yes | TTL extended: +60000ms | modes: post -> update`);

  // 5. Repost window (<=10s dedupe, >10s new draft with a different notificationKey).
  section("5. Repost window");
  const repost = makeHarness("repost", T0);
  const initial = await repost.store.ingest(syntheticCandidate(0, { notificationKey: "repost-1" }));
  checkEq(initial.status, "created", "repost initial create");
  if (initial.status === "created") repost.poster.apply(initial.draft.id, "post");

  repost.setNow(T0 + DEFAULT_REPOST_WINDOW_MS);
  const within = await repost.store.ingest(syntheticCandidate(0, { notificationKey: "repost-2" }));
  checkEq(within.status, "deduped", "repost within window status");
  if (within.status === "deduped") checkEq(within.reason, "repost_window", "repost window reason");
  repost.poster.apply(
    within.status === "deduped" ? within.draft.id : "",
    notificationModeForIngest(within),
  );

  repost.setNow(T0 + DEFAULT_REPOST_WINDOW_MS + 1);
  const after = await repost.store.ingest(syntheticCandidate(0, { notificationKey: "repost-3" }));
  checkEq(after.status, "created", "repost after window status");
  if (after.status === "created") repost.poster.apply(after.draft.id, "post");
  checkEq((await repost.store.list()).length, 2, "repost total drafts");
  checkEq(repost.poster.count("post"), 2, "repost posted notifications (no post on dedupe)");
  console.log(
    `Within ${DEFAULT_REPOST_WINDOW_MS}ms: deduped (0 posts) | after ${DEFAULT_REPOST_WINDOW_MS + 1}ms: created | drafts: 2`,
  );

  // 6. Group collapse, group summary, orphan summary.
  section("6. Group collapse and summaries");
  const groupHarness = makeHarness("group", T0);
  const groupKey = "sim-group-42";
  const g1 = await groupHarness.store.ingest(
    syntheticCandidate(0, {
      pkg: CORPUS_PACKAGES[0],
      notificationKey: "grp-key-1",
      groupKey,
      amount: 10_000,
    }),
  );
  const g2 = await groupHarness.store.ingest(
    syntheticCandidate(1, {
      pkg: CORPUS_PACKAGES[0],
      notificationKey: "grp-key-2",
      groupKey,
      amount: 20_000,
      merchant: "Burst Merchant 1",
    }),
  );
  const g3 = await groupHarness.store.ingest(
    syntheticCandidate(2, {
      pkg: CORPUS_PACKAGES[0],
      notificationKey: "grp-key-3",
      groupKey,
      amount: 30_000,
      merchant: "Burst Merchant 2",
    }),
  );
  checkEq(g1.status, "created", "group first created");
  checkEq(g2.status, "deduped", "group second deduped");
  checkEq(g3.status, "deduped", "group third deduped");
  if (g2.status === "deduped") checkEq(g2.reason, "group_key", "group second reason");
  if (g3.status === "deduped") checkEq(g3.reason, "group_key", "group third reason");

  const summary = await groupHarness.store.ingest(
    syntheticCandidate(3, {
      pkg: CORPUS_PACKAGES[0],
      notificationKey: "grp-summary",
      groupKey,
      isGroupSummary: true,
    }),
  );
  checkEq(summary.status, "deduped", "group summary deduped");
  if (summary.status === "deduped")
    checkEq(summary.reason, "group_summary", "group summary reason");
  const orphan = await groupHarness.store.ingest(
    syntheticCandidate(4, {
      notificationKey: "grp-orphan",
      groupKey: "sim-group-missing",
      isGroupSummary: true,
    }),
  );
  checkEq(orphan.status, "ignored", "orphan summary ignored");
  if (orphan.status === "ignored") checkEq(orphan.reason, "orphan_group_summary", "orphan reason");
  checkEq((await groupHarness.store.list()).length, 1, "group single draft");
  console.log(
    "3 distinct keys + group summary + orphan summary -> 1 draft | group_key: 2 | group_summary: 1 | orphan_group_summary: 1",
  );

  // 7. Ignore / dismiss / consume / clearAll with poster cancellation.
  section("7. Ignore, dismiss, consume, and clearAll lifecycle");
  const lifecycle = makeHarness("lifecycle", T0);
  const live: PendingDraft[] = [];
  for (let i = 0; i < 4; i += 1) {
    const r = await lifecycle.store.ingest(syntheticCandidate(i));
    checkEq(r.status, "created", `lifecycle create ${i}`);
    if (r.status !== "created") return;
    live.push(r.draft);
    lifecycle.poster.apply(r.draft.id, "post");
  }
  const [d0, d1, d2, d3] = live;
  checkEq((await lifecycle.store.ignore(d0.id))?.id, d0.id, "ignore removed target");
  lifecycle.poster.cancel(d0.id);
  checkEq(
    lifecycle.poster.active.has(computeNotificationId(d0.id)),
    false,
    "ignore canceled only target",
  );
  checkEq(lifecycle.poster.active.size, 3, "ignore kept other notifications");

  checkEq((await lifecycle.store.dismiss(d1.id))?.id, d1.id, "dismiss removed target");
  lifecycle.poster.cancel(d1.id);
  checkEq(lifecycle.poster.active.size, 2, "dismiss kept other notifications");

  checkEq((await lifecycle.store.consume(d2.id))?.id, d2.id, "consume removed target");
  lifecycle.poster.cancel(d2.id);
  checkEq(lifecycle.poster.active.size, 1, "consume kept other notification");

  checkEq((await lifecycle.store.clearAll()).length, 1, "clearAll removed remainder");
  lifecycle.poster.cancel(d3.id);
  checkEq(lifecycle.poster.active.size, 0, "clearAll canceled all notifications");
  checkEq((await lifecycle.store.list()).length, 0, "lifecycle final store empty");
  checkEq(lifecycle.poster.count("cancel"), 4, "lifecycle total cancel commands");
  console.log(
    `Removed drafts: 4 | targeted cancels: 3 | clearAll cancels: 1 | remaining active: 0`,
  );

  // 8. TTL boundary (exact 15m) and orphan cleanup.
  section("8. TTL boundary and orphan cleanup");
  const ttl = makeHarness("ttl", T0);
  const ttlDrafts: PendingDraft[] = [];
  for (let i = 0; i < 3; i += 1) {
    const r = await ttl.store.ingest(syntheticCandidate(i));
    if (r.status === "created") {
      ttlDrafts.push(r.draft);
      ttl.poster.apply(r.draft.id, "post");
    }
  }
  const expiresAt = ttlDrafts[0].expiresAt;
  ttl.setNow(expiresAt - 1);
  checkEq((await ttl.store.list()).length, 3, "active just before TTL boundary");
  ttl.setNow(expiresAt);
  checkEq((await ttl.store.list()).length, 0, "expired at exact TTL boundary");
  checkEq(await ttl.store.get(ttlDrafts[0].id), null, "expired get returns null");
  const expired = await ttl.store.cleanupExpired();
  checkEq(expired.length, 3, "cleanupExpired removed 3");
  ttl.poster.cancelMany(expired.map((d) => d.id));
  checkEq(ttl.poster.active.size, 0, "TTL cancels all poster notifications");

  const orphanHarness = makeHarness("orphan", expiresAt);
  const orphans: PendingDraft[] = [];
  for (let i = 0; i < 3; i += 1) {
    const r = await orphanHarness.store.ingest(syntheticCandidate(i));
    if (r.status === "created") {
      orphans.push(r.draft);
      orphanHarness.poster.apply(r.draft.id, "post");
    }
  }
  const kept = await orphanHarness.store.cleanupOrphans(new Set([orphans[1].id]));
  checkEq(kept.length, 2, "cleanupOrphans with non-empty active set removed 2");
  checkEq((await orphanHarness.store.list()).length, 1, "cleanupOrphans kept active ID");
  orphanHarness.poster.cancelMany(kept.map((d) => d.id));
  checkEq(orphanHarness.poster.active.size, 1, "cleanupOrphans canceled only removed IDs");
  const cleared = await orphanHarness.store.cleanupOrphans(new Set());
  checkEq(cleared.length, 1, "cleanupOrphans with empty active set removed last draft");
  orphanHarness.poster.cancelMany(cleared.map((d) => d.id));
  checkEq((await orphanHarness.store.list()).length, 0, "cleanupOrphans final empty");
  checkEq(orphanHarness.poster.active.size, 0, "cleanupOrphans final poster empty");
  console.log(`TTL boundary: 3/3 expired at +${DEFAULT_DRAFT_TTL_MS}ms | cleanupExpired: 3`);
  console.log(`cleanupOrphans: 2 removed (active set size 1), 1 removed (empty active set)`);

  // 9. Malformed stored envelope fail-safe.
  section("9. Malformed stored envelope fail-safe");
  const corrupt = makeHarness("corrupt", T0);
  let threw = false;
  try {
    await corrupt.storage.setItem(corrupt.storageKey, "{not-json");
    checkEq((await corrupt.store.list()).length, 0, "malformed JSON returns empty list");
    checkEq(await corrupt.store.get("any-id"), null, "malformed JSON get returns null");
    checkEq(
      (await corrupt.store.cleanupExpired()).length,
      0,
      "malformed JSON cleanup returns empty",
    );
    await corrupt.storage.setItem(
      corrupt.storageKey,
      JSON.stringify({ version: 999, drafts: [{ id: "bad" }] }),
    );
    checkEq((await corrupt.store.list()).length, 0, "wrong version returns empty list");
  } catch {
    threw = true;
  }
  checkEq(threw, false, "corrupt storage never throws");
  console.log("Malformed JSON + wrong-version envelope -> empty results, no throw");

  // 10. Wallet mapping stub audit on 44 corpus-derived drafts + 1 unmapped package.
  section("10. Wallet mapping stub audit");
  let suggested = 0;
  let categoryBlank = 0;
  for (const { draft } of corpusDrafts) {
    const defaults = resolveFormDefaults(draft.pkg);
    suggested += Number(defaults.wallet !== null);
    categoryBlank += Number(defaults.category === null);
    checkEq(JSON.stringify(Object.keys(defaults).sort()), '["category","wallet"]', "defaults keys");
    if (defaults.wallet !== null) {
      checkEq(
        JSON.stringify(Object.keys(defaults.wallet).sort()),
        '["walletLabel","walletType"]',
        "wallet keys",
      );
    }
  }
  const unmapped = resolveFormDefaults("id.spike.unmapped");
  checkEq(unmapped.wallet, null, "unmapped synthetic package -> null wallet");
  checkEq(unmapped.category, null, "unmapped synthetic package -> blank category");
  checkEq(suggested, 44, "corpus drafts with wallet suggestion");
  checkEq(categoryBlank, 44, "corpus drafts with blank category");
  console.log(
    `Mapped: ${suggested}/${corpusDrafts.length} | category blank: ${categoryBlank}/${corpusDrafts.length}`,
  );
  console.log("Unmapped synthetic package: wallet=null (blank form), category=null");

  console.log("");
  console.log(`TOTAL FAILURES: ${totalFailures}`);
  process.exitCode = totalFailures === 0 ? 0 : 1;
}

void simulate();
