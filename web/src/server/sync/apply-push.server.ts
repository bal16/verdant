import { and, eq, sql } from 'drizzle-orm';

import type { Db } from '../db/client.server';
import { budgets, categories, syncCounters, tombstones, transactions, wallets } from '../db/schema';
import { shouldApplyRecord, shouldApplyTombstone } from './merge-decision';
import { recalculateUserWalletBalances } from './recalculate.server';
import {
  allocateRevisionBlock,
  finishRevisionBlock,
  heartbeatRevisionBlock
} from './revisions.server';
import type { SyncPayload } from './sync-contract';

export interface ApplySyncPushParams {
  userId: string;
  deviceId: string;
  changes: SyncPayload;
}

export interface ApplySyncPushResult {
  revision: number;
  applied: number;
  skipped: number;
}

type SyncTableName = SyncPayload['tombstones'][number]['tableName'];
type CategoryItem = SyncPayload['categories'][number];
type WalletItem = SyncPayload['wallets'][number];
type BudgetItem = SyncPayload['budgets'][number];
type TransactionItem = SyncPayload['transactions'][number];

// Child-first tombstone order mirrors mobile Phase 1 priorities
// (transactions 0, budgets 1, wallets 2, categories 3) exactly, so
// composite FKs never block a parent delete the same batch made safe.
const TOMBSTONE_DELETE_ORDER: SyncTableName[] = [
  'transactions',
  'budgets',
  'wallets',
  'categories'
];

interface PlannedTombstone {
  id: string;
  tableName: SyncTableName;
  deletedAt: Date;
  deleteRecord: boolean;
  writeTombstone: boolean;
}

type PlannedRecord =
  | { kind: 'clearTombstone'; id: string; incomingUpdatedAt: Date }
  | { kind: 'upsertCategory'; item: CategoryItem }
  | { kind: 'upsertWallet'; item: WalletItem }
  | { kind: 'upsertBudget'; item: BudgetItem }
  | { kind: 'upsertTransaction'; item: TransactionItem };

interface RecordStateEntry {
  updatedAtMs: number;
}

interface TransactionStateEntry extends RecordStateEntry {
  walletId: string;
  targetWalletId: string | null;
  categoryId: string | null;
}

interface BudgetStateEntry extends RecordStateEntry {
  categoryId: string;
}

interface TombstoneStateEntry {
  deletedAtMs: number;
  tableName: string;
}

// Applies one validated sync batch for one user, mirroring the mobile
// importSyncData merge (services/sync.module.ts) statement by
// statement in the Task 2 chosen push mode: sequential idempotent
// statements, one revision block reserved first, balance
// recalculation last. No interactive transaction spans the batch
// (neon-http cannot run one), so a failure mid-batch leaves earlier
// writes committed and a re-push of the corrected batch converges
// through LWW — pinned by the mid-batch failure test.
//
// Counting: `applied` counts SOURCE ITEMS (one incoming tombstone or
// record) that caused at least one server write: record upsert,
// tombstone insert/refresh, record deletion via tombstone, or
// tombstone clear. `skipped` counts source items that caused no write
// (predicate-false, FK-guard hit, equal/stale tombstone refresh, or a
// record losing LWW without clearing anything). An item that both
// clears a tombstone and upserts its record counts once.
//
// Counting honesty under concurrency: counts are snapshot-planned.
// Execution re-guards every planned write with a DB-level LWW
// conditional (C1: `setWhere` on upserts, timestamp predicates on
// deletes), so under concurrent pushes an individual planned write
// may be rejected by the database — its allocated revision becomes
// an allowed gap — and reported counts may differ from executed
// writes. The final converged state is what matters; counts are
// advisory.
//
// Concurrency: two same-user pushes can interleave because no
// transaction serializes the batch. Safety no longer rests on the
// snapshot alone: every planned write is re-guarded in the DB, so a
// stale planned write can never overwrite a concurrently committed
// newer row, and revision blocks stay disjoint (single atomic
// counter statement). Balances converge because recalculation is
// ONE atomic UPDATE per wallet (see recalculate.server.ts): its
// single-statement snapshot plus row-lock writer ordering guarantee
// the final writer's computation includes all inserts committed
// before its snapshot, and any later insert belongs to a push whose
// recalc statement snapshots after it — final balance exact after
// all pushes land. Rows are only ever (userId, id)-scoped, so
// concurrent pushes for different users never interact.
export const applySyncPush = async (
  db: Db,
  params: ApplySyncPushParams
): Promise<ApplySyncPushResult> => {
  const { userId, changes } = params;
  // deviceId is part of the push contract but carries no server-side
  // state in v1: ownership always comes from the session userId.

  // (1) Read this user's rows (every read/write below is scoped by
  // userId; client ids live in the owner's namespace) and decide the
  // whole batch in memory against evolving state, exactly as mobile's
  // sequential transaction does.
  const existingCategories = await db
    .select()
    .from(categories)
    .where(eq(categories.userId, userId));
  const existingWallets = await db.select().from(wallets).where(eq(wallets.userId, userId));
  const existingBudgets = await db.select().from(budgets).where(eq(budgets.userId, userId));
  const existingTransactions = await db
    .select()
    .from(transactions)
    .where(eq(transactions.userId, userId));
  const existingTombstones = await db
    .select()
    .from(tombstones)
    .where(eq(tombstones.userId, userId));

  const categoryState = new Map<string, RecordStateEntry>(
    existingCategories.map((row) => [row.id, { updatedAtMs: row.updatedAt.getTime() }])
  );
  const walletState = new Map<string, RecordStateEntry>(
    existingWallets.map((row) => [row.id, { updatedAtMs: row.updatedAt.getTime() }])
  );
  const budgetState = new Map<string, BudgetStateEntry>(
    existingBudgets.map((row) => [
      row.id,
      { updatedAtMs: row.updatedAt.getTime(), categoryId: row.categoryId }
    ])
  );
  const transactionState = new Map<string, TransactionStateEntry>(
    existingTransactions.map((row) => [
      row.id,
      {
        updatedAtMs: row.updatedAt.getTime(),
        walletId: row.walletId,
        targetWalletId: row.targetWalletId,
        categoryId: row.categoryId
      }
    ])
  );
  // Tombstone identity is the bare record id, regardless of tableName
  // (mobile Phase-2 lookup reads Tombstones by id only).
  const tombstoneState = new Map<string, TombstoneStateEntry>(
    existingTombstones.map((row) => [
      row.id,
      { deletedAtMs: row.deletedAt.getTime(), tableName: row.tableName }
    ])
  );

  let applied = 0;
  let skipped = 0;
  let revisionsNeeded = 0;

  // (2) Tombstone phase, child-first. Per incoming tombstone:
  // predicate-false skips entirely; otherwise the FK guards run first
  // (a guard hit skips BOTH the record delete and the tombstone
  // insert/refresh, exactly like mobile's `continue`); otherwise the
  // record is deleted if present and the tombstone row is inserted,
  // or refreshed only when strictly newer. A revision is allocated
  // only for an actual tombstone insert/refresh.
  const tombstonePlans: PlannedTombstone[] = [];
  // Stable child-first ordering (payload order preserved within each
  // bucket, as with mobile's stable sort by priority).
  const sortedTombstones = TOMBSTONE_DELETE_ORDER.flatMap((tableName) =>
    changes.tombstones.filter((t) => t.tableName === tableName)
  );

  for (const incoming of sortedTombstones) {
    const incomingDeletedMs = incoming.deletedAt.getTime();
    const stateForTable =
      incoming.tableName === 'wallets'
        ? walletState
        : incoming.tableName === 'categories'
          ? categoryState
          : incoming.tableName === 'budgets'
            ? budgetState
            : transactionState;
    const existing = stateForTable.get(incoming.id);
    const existingTombstone = tombstoneState.get(incoming.id);

    if (
      !shouldApplyTombstone(
        existing?.updatedAtMs ?? null,
        existingTombstone?.deletedAtMs ?? null,
        incomingDeletedMs
      )
    ) {
      skipped += 1;
      continue;
    }

    if (existing) {
      if (incoming.tableName === 'wallets') {
        const guarded = [...transactionState.values()].some(
          (tx) => tx.walletId === incoming.id || tx.targetWalletId === incoming.id
        );
        if (guarded) {
          skipped += 1;
          continue;
        }
      } else if (incoming.tableName === 'categories') {
        const guarded =
          [...transactionState.values()].some((tx) => tx.categoryId === incoming.id) ||
          [...budgetState.values()].some((budget) => budget.categoryId === incoming.id);
        if (guarded) {
          skipped += 1;
          continue;
        }
      }
      stateForTable.delete(incoming.id);
    }

    let writeTombstone = false;
    if (!existingTombstone || incomingDeletedMs > existingTombstone.deletedAtMs) {
      writeTombstone = true;
      tombstoneState.set(incoming.id, {
        deletedAtMs: incomingDeletedMs,
        tableName: incoming.tableName
      });
    }

    const deleteRecord = existing !== undefined;
    if (deleteRecord || writeTombstone) {
      applied += 1;
    } else {
      skipped += 1;
    }
    if (writeTombstone) {
      revisionsNeeded += 1;
    }
    tombstonePlans.push({
      id: incoming.id,
      tableName: incoming.tableName,
      deletedAt: incoming.deletedAt,
      deleteRecord,
      writeTombstone
    });
  }

  // (3) Record phase, parent-first (categories, wallets, budgets,
  // transactions). Tombstone clearing is INDEPENDENT of the record
  // outcome: when the incoming record is strictly newer than the
  // tombstone, the tombstone row is deleted even if the record then
  // loses to the existing row (mobile clears before comparing). The
  // pre-clear tombstone snapshot feeds shouldApplyRecord.
  const recordPlans: PlannedRecord[] = [];

  const decideRecord = (
    existing: RecordStateEntry | undefined,
    tombstone: TombstoneStateEntry | undefined,
    incomingUpdatedMs: number
  ): { clearTombstone: boolean; apply: boolean } => ({
    // WHY this clear allocates no revision: the tombstone row is
    // deleted, so there is nothing left for a pull cursor to fetch.
    // Peers learn the outcome from the winning record's own fresh
    // revision (or, when the record loses, from the existing row they
    // already converge on through their own LWW comparison).
    clearTombstone: tombstone !== undefined && incomingUpdatedMs > tombstone.deletedAtMs,
    apply: shouldApplyRecord(
      existing?.updatedAtMs ?? null,
      tombstone?.deletedAtMs ?? null,
      incomingUpdatedMs
    )
  });

  for (const item of changes.categories) {
    const incomingUpdatedMs = item.updatedAt.getTime();
    const { clearTombstone, apply } = decideRecord(
      categoryState.get(item.id),
      tombstoneState.get(item.id),
      incomingUpdatedMs
    );
    if (clearTombstone) {
      tombstoneState.delete(item.id);
      recordPlans.push({ kind: 'clearTombstone', id: item.id, incomingUpdatedAt: item.updatedAt });
    }
    if (apply) {
      categoryState.set(item.id, { updatedAtMs: incomingUpdatedMs });
      revisionsNeeded += 1;
      recordPlans.push({ kind: 'upsertCategory', item });
    }
    if (clearTombstone || apply) {
      applied += 1;
    } else {
      skipped += 1;
    }
  }

  for (const item of changes.wallets) {
    const incomingUpdatedMs = item.updatedAt.getTime();
    const { clearTombstone, apply } = decideRecord(
      walletState.get(item.id),
      tombstoneState.get(item.id),
      incomingUpdatedMs
    );
    if (clearTombstone) {
      tombstoneState.delete(item.id);
      recordPlans.push({ kind: 'clearTombstone', id: item.id, incomingUpdatedAt: item.updatedAt });
    }
    if (apply) {
      walletState.set(item.id, { updatedAtMs: incomingUpdatedMs });
      revisionsNeeded += 1;
      recordPlans.push({ kind: 'upsertWallet', item });
    }
    if (clearTombstone || apply) {
      applied += 1;
    } else {
      skipped += 1;
    }
  }

  for (const item of changes.budgets) {
    const incomingUpdatedMs = item.updatedAt.getTime();
    const { clearTombstone, apply } = decideRecord(
      budgetState.get(item.id),
      tombstoneState.get(item.id),
      incomingUpdatedMs
    );
    if (clearTombstone) {
      tombstoneState.delete(item.id);
      recordPlans.push({ kind: 'clearTombstone', id: item.id, incomingUpdatedAt: item.updatedAt });
    }
    if (apply) {
      budgetState.set(item.id, { updatedAtMs: incomingUpdatedMs, categoryId: item.categoryId });
      revisionsNeeded += 1;
      recordPlans.push({ kind: 'upsertBudget', item });
    }
    if (clearTombstone || apply) {
      applied += 1;
    } else {
      skipped += 1;
    }
  }

  for (const item of changes.transactions) {
    const incomingUpdatedMs = item.updatedAt.getTime();
    const { clearTombstone, apply } = decideRecord(
      transactionState.get(item.id),
      tombstoneState.get(item.id),
      incomingUpdatedMs
    );
    if (clearTombstone) {
      tombstoneState.delete(item.id);
      recordPlans.push({ kind: 'clearTombstone', id: item.id, incomingUpdatedAt: item.updatedAt });
    }
    if (apply) {
      transactionState.set(item.id, {
        updatedAtMs: incomingUpdatedMs,
        walletId: item.walletId,
        targetWalletId: item.targetWalletId ?? null,
        categoryId: item.categoryId ?? null
      });
      revisionsNeeded += 1;
      recordPlans.push({ kind: 'upsertTransaction', item });
    }
    if (clearTombstone || apply) {
      applied += 1;
    } else {
      skipped += 1;
    }
  }

  // Allocate one revision block for every row this push will write
  // (record upserts + tombstone insert/refreshes). Record deletions
  // and tombstone clears write no surviving row, so they consume no
  // revision: peers observe deletions through the tombstone row.
  // WHY the block is registered (Task 9 pull safety): revisions are
  // allocated as a block BEFORE sequential execution, so a concurrent
  // pull may observe counter head beyond committed rows. The block
  // is registered `open` atomically with the counter advance, its
  // heartbeat is refreshed once per planned item (a tombstone item
  // heartbeats once before its up-to-two writes) and again before
  // recalculation, and the `finally` below marks it `finished` on
  // success OR failure — so pull can treat only fresh open blocks
  // as barriers and can skip burned gaps inside finished blocks. A
  // push that dies with the process never reaches `finally`; its
  // block heartbeat then ages past REVISION_BLOCK_STALE_MS and pull
  // stops barring on it (as it also does — accepted v1 residual —
  // for a live push paused >TTL between heartbeats).
  const allocatedBlock =
    revisionsNeeded > 0 ? await allocateRevisionBlock(db, userId, revisionsNeeded) : undefined;
  const allocated = allocatedBlock
    ? Array.from({ length: revisionsNeeded }, (_, index) => allocatedBlock.start + index)
    : [];
  let revisionCursor = 0;
  const nextRevision = (): number => {
    const revision = allocated[revisionCursor];
    revisionCursor += 1;
    return revision;
  };

  let headRevision: number;
  if (allocated.length > 0) {
    headRevision = allocated[allocated.length - 1];
  } else {
    const [counter] = await db
      .select({ revision: syncCounters.revision })
      .from(syncCounters)
      .where(eq(syncCounters.userId, userId));
    headRevision = counter?.revision ?? 0;
  }

  try {
    // Execute tombstone plans in child-first order. Every statement is
    // re-guarded at execution time (C1): record deletions only where
    // the stored updated_at is still older than the incoming
    // deleted_at, and the tombstone refresh upsert only where the
    // stored deleted_at is still older — a concurrently written newer
    // row/tombstone always survives a stale planned write.
    for (const plan of tombstonePlans) {
      if (allocatedBlock) {
        await heartbeatRevisionBlock(db, userId, allocatedBlock.start);
      }
      if (plan.deleteRecord) {
        if (plan.tableName === 'transactions') {
          await db
            .delete(transactions)
            .where(
              and(
                eq(transactions.userId, userId),
                eq(transactions.id, plan.id),
                sql`${transactions.updatedAt} < ${plan.deletedAt}`
              )
            );
        } else if (plan.tableName === 'budgets') {
          await db
            .delete(budgets)
            .where(
              and(
                eq(budgets.userId, userId),
                eq(budgets.id, plan.id),
                sql`${budgets.updatedAt} < ${plan.deletedAt}`
              )
            );
        } else if (plan.tableName === 'wallets') {
          await db
            .delete(wallets)
            .where(
              and(
                eq(wallets.userId, userId),
                eq(wallets.id, plan.id),
                sql`${wallets.updatedAt} < ${plan.deletedAt}`
              )
            );
        } else {
          await db
            .delete(categories)
            .where(
              and(
                eq(categories.userId, userId),
                eq(categories.id, plan.id),
                sql`${categories.updatedAt} < ${plan.deletedAt}`
              )
            );
        }
      }
      if (plan.writeTombstone) {
        const serverRevision = nextRevision();
        await db
          .insert(tombstones)
          .values({
            id: plan.id,
            userId,
            tableName: plan.tableName,
            deletedAt: plan.deletedAt,
            serverRevision
          })
          .onConflictDoUpdate({
            target: [tombstones.userId, tombstones.id],
            set: {
              tableName: plan.tableName,
              deletedAt: plan.deletedAt,
              serverRevision
            },
            setWhere: sql`excluded.deleted_at > ${tombstones.deletedAt}`
          });
      }
    }

    // Execute record plans in parent-first order. Every applied row
    // (including wallets, whose payload balance is written as-is and
    // then overwritten by the final recalculation) carries its fresh
    // serverRevision in this same push. Each upsert is DB-guarded by
    // `setWhere: excluded.updated_at > <table>.updated_at` (C1) and the
    // tombstone-clear delete only where deleted_at is still older than
    // the incoming edit, so concurrently committed newer data always
    // wins over a stale planned write.
    for (const plan of recordPlans) {
      if (allocatedBlock) {
        await heartbeatRevisionBlock(db, userId, allocatedBlock.start);
      }
      if (plan.kind === 'clearTombstone') {
        await db
          .delete(tombstones)
          .where(
            and(
              eq(tombstones.userId, userId),
              eq(tombstones.id, plan.id),
              sql`${tombstones.deletedAt} < ${plan.incomingUpdatedAt}`
            )
          );
      } else if (plan.kind === 'upsertCategory') {
        const { item } = plan;
        const serverRevision = nextRevision();
        await db
          .insert(categories)
          .values({
            id: item.id,
            userId,
            name: item.name,
            type: item.type,
            icon: item.icon,
            color: item.color,
            serverRevision,
            createdAt: item.createdAt,
            updatedAt: item.updatedAt
          })
          .onConflictDoUpdate({
            target: [categories.userId, categories.id],
            set: {
              name: item.name,
              type: item.type,
              icon: item.icon,
              color: item.color,
              serverRevision,
              createdAt: item.createdAt,
              updatedAt: item.updatedAt
            },
            setWhere: sql`excluded.updated_at > ${categories.updatedAt}`
          });
      } else if (plan.kind === 'upsertWallet') {
        const { item } = plan;
        const serverRevision = nextRevision();
        await db
          .insert(wallets)
          .values({
            id: item.id,
            userId,
            name: item.name,
            type: item.type,
            icon: item.icon,
            balance: item.balance,
            initialBalance: item.initialBalance,
            serverRevision,
            createdAt: item.createdAt,
            updatedAt: item.updatedAt
          })
          .onConflictDoUpdate({
            target: [wallets.userId, wallets.id],
            set: {
              name: item.name,
              type: item.type,
              icon: item.icon,
              balance: item.balance,
              initialBalance: item.initialBalance,
              serverRevision,
              createdAt: item.createdAt,
              updatedAt: item.updatedAt
            },
            setWhere: sql`excluded.updated_at > ${wallets.updatedAt}`
          });
      } else if (plan.kind === 'upsertBudget') {
        const { item } = plan;
        const serverRevision = nextRevision();
        await db
          .insert(budgets)
          .values({
            id: item.id,
            userId,
            categoryId: item.categoryId,
            amount: item.amount,
            period: item.period,
            startDate: item.startDate,
            endDate: item.endDate,
            serverRevision,
            createdAt: item.createdAt,
            updatedAt: item.updatedAt
          })
          .onConflictDoUpdate({
            target: [budgets.userId, budgets.id],
            set: {
              categoryId: item.categoryId,
              amount: item.amount,
              period: item.period,
              startDate: item.startDate,
              endDate: item.endDate,
              serverRevision,
              createdAt: item.createdAt,
              updatedAt: item.updatedAt
            },
            setWhere: sql`excluded.updated_at > ${budgets.updatedAt}`
          });
      } else {
        const { item } = plan;
        const serverRevision = nextRevision();
        await db
          .insert(transactions)
          .values({
            id: item.id,
            userId,
            walletId: item.walletId,
            categoryId: item.categoryId ?? null,
            amount: item.amount,
            type: item.type,
            targetWalletId: item.targetWalletId ?? null,
            notes: item.notes ?? null,
            transactionDate: item.transactionDate,
            syncedAt: item.syncedAt ?? null,
            serverRevision,
            createdAt: item.createdAt,
            updatedAt: item.updatedAt
          })
          .onConflictDoUpdate({
            target: [transactions.userId, transactions.id],
            set: {
              walletId: item.walletId,
              categoryId: item.categoryId ?? null,
              amount: item.amount,
              type: item.type,
              targetWalletId: item.targetWalletId ?? null,
              notes: item.notes ?? null,
              transactionDate: item.transactionDate,
              syncedAt: item.syncedAt ?? null,
              serverRevision,
              createdAt: item.createdAt,
              updatedAt: item.updatedAt
            },
            setWhere: sql`excluded.updated_at > ${transactions.updatedAt}`
          });
      }
    }

    // (4) Recalculate last, from stored rows only. Heartbeat first:
    // recalculation over a large ledger is the longest heartbeat-free
    // stretch in the push, so refresh the barrier right before it.
    if (allocatedBlock) {
      await heartbeatRevisionBlock(db, userId, allocatedBlock.start);
    }
    await recalculateUserWalletBalances(db, userId);
  } finally {
    // WHY finally (not only the success path): a failed push must
    // release its barrier too — revisions it never wrote become
    // permanent finished-block gaps that pull may skip, while its
    // already-committed rows stay deliverable. A finish failure must
    // not mask the original outcome; the stale-heartbeat TTL in pull
    // is the backstop for a block that never gets finished.
    if (allocatedBlock) {
      await finishRevisionBlock(db, userId, allocatedBlock.start).catch(() => undefined);
    }
  }

  return { revision: headRevision, applied, skipped };
};
