import { createServerFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import { and, asc, desc, eq } from 'drizzle-orm';
import { z } from 'zod';

import { createLogger } from '@/lib/logger';
import { getAuth } from '@/server/auth/auth.server';
import { requireSessionUser } from '@/server/auth/session.server';
import { getDb, getServerEnv, type Db } from '@/server/db/client.server';
import * as schema from '@/server/db/schema';

const logger = createLogger('AccountFn');

// Account-panel writes only (spec decision #9): profile name, session
// revoke, data export, account deletion. No financial row is ever
// created or mutated here — export reads them, deletion removes them
// as part of erasing the account itself. Every core takes `db` and
// `userId` explicitly (derived from the server session at the fn
// boundary, never from client input) so DB-gated tests exercise the
// exact code paths the server functions run.

// Sentinel for "no recognizable browser/OS in the stored UA". Browser
// and OS names are proper nouns and stay locale-independent, but the
// fallback phrase is ordinary copy, so the UI replaces this exact
// sentinel with its localized unknown-device string (see
// account-settings.tsx); cores never localize.
export const UNKNOWN_DEVICE_LABEL = 'Unknown device';
export const MAX_PROFILE_NAME_LENGTH = 100;

// Pure heuristic over the stored user-agent string. Order matters:
// Edge/Opera/Samsung UAs also contain Chrome/, iOS UAs contain
// "like Mac OS X", and Android UAs contain "Linux" — the more
// specific tokens must win first.
export const deviceLabelForUserAgent = (userAgent: string | null | undefined): string => {
  const ua = userAgent ?? '';

  let browser: string | null = null;
  if (/Edg\//.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/.test(ua)) browser = 'Opera';
  else if (/SamsungBrowser\//.test(ua)) browser = 'Samsung Internet';
  else if (/CriOS\/|Chrome\//.test(ua)) browser = 'Chrome';
  else if (/FxiOS\/|Firefox\//.test(ua)) browser = 'Firefox';
  else if (/Safari\//.test(ua)) browser = 'Safari';

  let os: string | null = null;
  if (/Windows/.test(ua)) os = 'Windows';
  else if (/iPhone/.test(ua)) os = 'iPhone';
  else if (/iPad/.test(ua)) os = 'iPad';
  else if (/iPod/.test(ua)) os = 'iPod';
  else if (/Android/.test(ua)) os = 'Android';
  else if (/CrOS/.test(ua)) os = 'ChromeOS';
  else if (/Macintosh|Mac OS X/.test(ua)) os = 'macOS';
  else if (/Linux/.test(ua)) os = 'Linux';

  if (browser && os) return `${browser} on ${os}`;
  return browser ?? os ?? UNKNOWN_DEVICE_LABEL;
};

export interface MySessionRow {
  id: string;
  deviceLabel: string;
  createdAtISO: string;
  expiresAtISO: string;
  current: boolean;
}

const toIsoString = (value: Date | string): string =>
  value instanceof Date ? value.toISOString() : new Date(value).toISOString();

export const listMySessionsCore = async (
  db: Db,
  params: { userId: string; currentSessionId?: string | null }
): Promise<MySessionRow[]> => {
  const rows = await db
    .select({
      id: schema.authSession.id,
      userAgent: schema.authSession.userAgent,
      createdAt: schema.authSession.createdAt,
      expiresAt: schema.authSession.expiresAt
    })
    .from(schema.authSession)
    .where(eq(schema.authSession.userId, params.userId))
    // id ASC tiebreak: createdAt alone leaves equal-timestamp rows
    // in unspecified (heap) order, which would shuffle the list
    // between calls.
    .orderBy(desc(schema.authSession.createdAt), asc(schema.authSession.id));

  return rows.map((row) => ({
    id: row.id,
    deviceLabel: deviceLabelForUserAgent(row.userAgent),
    createdAtISO: toIsoString(row.createdAt),
    expiresAtISO: toIsoString(row.expiresAt),
    current: params.currentSessionId != null && row.id === params.currentSessionId
  }));
};

// Scoped direct delete: the WHERE clause ties the row to the caller,
// so another user's session id (or a nonexistent one) simply matches
// nothing and reports revoked:false. Better Auth's revokeSession
// endpoint keys on the session *token* instead of the id we expose
// to the client, which would force token lookups here; the row
// delete is equivalent (getSession resolves by token) and directly
// testable at the core layer.
export const revokeMySessionCore = async (
  db: Db,
  params: { userId: string; sessionId: string }
): Promise<{ revoked: boolean }> => {
  const deleted = await db
    .delete(schema.authSession)
    .where(
      and(eq(schema.authSession.id, params.sessionId), eq(schema.authSession.userId, params.userId))
    )
    // Bare .returning(): the neon-http Db variant takes no selection
    // (same constraint as invites.server.ts).
    .returning();
  return { revoked: deleted.length > 0 };
};

const normalizeProfileName = (name: string): string => {
  const trimmed = name.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_PROFILE_NAME_LENGTH) {
    // 'Invalid ' prefix matches the Task 12 fns' error mapping so the
    // server function can surface a clean generic message.
    throw new Error('Invalid profile name.');
  }
  return trimmed;
};

export const updateMyProfileCore = async (
  db: Db,
  params: { userId: string; name: string }
): Promise<{ name: string }> => {
  const name = normalizeProfileName(params.name);
  await db.update(schema.authUser).set({ name }).where(eq(schema.authUser.id, params.userId));
  return { name };
};

export type AccountExportFormat = 'json' | 'csv';
export interface AccountExportResult {
  fileName: string;
  mimeType: string;
  content: string;
}

// Export file names mirror the mobile adapter's timestamped pattern
// (sync-file.adapter.ts: spendsense_backup_<ts>.json /
// transactions_export_<ts>.csv) with the web export documented as:
//   JSON -> spendsense-export-<epochMs>.json
//   CSV  -> spendsense-transactions-<epochMs>.csv
// Rows are ordered deterministically (createdAt asc, then id asc;
// tombstones by deletedAt asc, then id) so exports are byte-stable
// for a given dataset.
const buildExportPayload = async (db: Db, userId: string) => {
  const [categories, wallets, budgets, transactions, tombstones] = await Promise.all([
    db
      .select({
        id: schema.categories.id,
        name: schema.categories.name,
        type: schema.categories.type,
        icon: schema.categories.icon,
        color: schema.categories.color,
        createdAt: schema.categories.createdAt,
        updatedAt: schema.categories.updatedAt
      })
      .from(schema.categories)
      .where(eq(schema.categories.userId, userId))
      .orderBy(asc(schema.categories.createdAt), asc(schema.categories.id)),
    db
      .select({
        id: schema.wallets.id,
        name: schema.wallets.name,
        type: schema.wallets.type,
        icon: schema.wallets.icon,
        balance: schema.wallets.balance,
        initialBalance: schema.wallets.initialBalance,
        createdAt: schema.wallets.createdAt,
        updatedAt: schema.wallets.updatedAt
      })
      .from(schema.wallets)
      .where(eq(schema.wallets.userId, userId))
      .orderBy(asc(schema.wallets.createdAt), asc(schema.wallets.id)),
    db
      .select({
        id: schema.budgets.id,
        categoryId: schema.budgets.categoryId,
        amount: schema.budgets.amount,
        period: schema.budgets.period,
        startDate: schema.budgets.startDate,
        endDate: schema.budgets.endDate,
        createdAt: schema.budgets.createdAt,
        updatedAt: schema.budgets.updatedAt
      })
      .from(schema.budgets)
      .where(eq(schema.budgets.userId, userId))
      .orderBy(asc(schema.budgets.createdAt), asc(schema.budgets.id)),
    db
      .select({
        id: schema.transactions.id,
        walletId: schema.transactions.walletId,
        categoryId: schema.transactions.categoryId,
        amount: schema.transactions.amount,
        type: schema.transactions.type,
        targetWalletId: schema.transactions.targetWalletId,
        notes: schema.transactions.notes,
        transactionDate: schema.transactions.transactionDate,
        syncedAt: schema.transactions.syncedAt,
        createdAt: schema.transactions.createdAt,
        updatedAt: schema.transactions.updatedAt
      })
      .from(schema.transactions)
      .where(eq(schema.transactions.userId, userId))
      .orderBy(asc(schema.transactions.createdAt), asc(schema.transactions.id)),
    db
      .select({
        id: schema.tombstones.id,
        tableName: schema.tombstones.tableName,
        deletedAt: schema.tombstones.deletedAt
      })
      .from(schema.tombstones)
      .where(eq(schema.tombstones.userId, userId))
      .orderBy(asc(schema.tombstones.deletedAt), asc(schema.tombstones.id))
  ]);

  // Key order mirrors mobile getSyncExportData (sync.module.ts);
  // Date values serialize to ISO strings through JSON.stringify.
  return {
    wallets: wallets.map((row) => ({ ...row })),
    categories: categories.map((row) => ({ ...row })),
    transactions: transactions.map((row) => ({ ...row })),
    budgets: budgets.map((row) => ({ ...row })),
    tombstones: tombstones.map((row) => ({ ...row })),
    exportedAt: new Date().toISOString()
  };
};

// Mirrors mobile exportTransactionsCSV exactly (sync-file.adapter.ts):
// same header, notes always double-quoted with internal quotes
// doubled (empty when null/empty), null category/target empty, dates
// as ISO strings, one trailing newline per row.
const buildTransactionsCsv = (
  transactions: Awaited<ReturnType<typeof buildExportPayload>>['transactions']
): string => {
  let csv =
    'ID,WalletID,CategoryID,Amount,Type,TargetWalletID,Notes,TransactionDate,CreatedAt,UpdatedAt\n';
  for (const tx of transactions) {
    const notes = tx.notes ? `"${tx.notes.replace(/"/g, '""')}"` : '';
    csv += `${tx.id},${tx.walletId},${tx.categoryId ?? ''},${tx.amount},${tx.type},${tx.targetWalletId ?? ''},${notes},${toIsoString(tx.transactionDate)},${toIsoString(tx.createdAt)},${toIsoString(tx.updatedAt)}\n`;
  }
  return csv;
};

export const exportMyDataCore = async (
  db: Db,
  params: { userId: string; format: AccountExportFormat }
): Promise<AccountExportResult> => {
  const payload = await buildExportPayload(db, params.userId);
  if (params.format === 'csv') {
    return {
      fileName: `spendsense-transactions-${Date.now()}.csv`,
      mimeType: 'text/csv',
      content: buildTransactionsCsv(payload.transactions)
    };
  }
  return {
    fileName: `spendsense-export-${Date.now()}.json`,
    mimeType: 'application/json',
    content: JSON.stringify(payload, null, 2)
  };
};

// WHY no interactive transaction: the production neon-http driver has
// no interactive transactions (Task 2 spike), and every statement
// here is a scoped delete that is a no-op when its rows are already
// gone, so the core itself is idempotent — re-running it after a
// partial failure converges to the same end state (proven by the
// double-delete assertion in account.test.ts). Retryability through
// the HTTP surface splits by where the failure lands, because the
// caller's session rows delete BEFORE the account/user rows below:
// a failure before the session delete can be retried in the same
// session; a failure after it leaves the user row present but
// sessionless, so the user must sign in again (the user row still
// exists, so re-login recovers) and retry with the fresh session,
// which then deletes the remaining scoped rows. invites.redeemedByUserId
// is nulled by its FK ON DELETE SET NULL (schema.ts) and the invite
// row is retained for audit; verification rows carry no user linkage
// in the schema and are left untouched.
export const deleteMyAccountCore = async (
  db: Db,
  params: { userId: string }
): Promise<{ deleted: true }> => {
  const { userId } = params;
  await db.delete(schema.transactions).where(eq(schema.transactions.userId, userId));
  await db.delete(schema.budgets).where(eq(schema.budgets.userId, userId));
  await db.delete(schema.tombstones).where(eq(schema.tombstones.userId, userId));
  await db.delete(schema.wallets).where(eq(schema.wallets.userId, userId));
  await db.delete(schema.categories).where(eq(schema.categories.userId, userId));
  await db.delete(schema.syncRevisionBlocks).where(eq(schema.syncRevisionBlocks.userId, userId));
  await db.delete(schema.syncCounters).where(eq(schema.syncCounters.userId, userId));
  await db.delete(schema.authSession).where(eq(schema.authSession.userId, userId));
  await db.delete(schema.authAccount).where(eq(schema.authAccount.userId, userId));
  await db.delete(schema.authUser).where(eq(schema.authUser.id, userId));
  return { deleted: true };
};

// --- Server functions -------------------------------------------------
// Session resolution happens BEFORE the try block (Task 12 pattern):
// anonymous callers get requireSessionUser's 401 Response untouched.
// Inside the try, errors are mapped to fixed generic messages and
// logged by error name only — raw messages can embed caller-supplied
// values that must not echo into logs or responses.

export const listMySessionsFn = createServerFn({ method: 'GET' }).handler(async () => {
  const headers = getRequest().headers;
  const user = await requireSessionUser(headers);
  try {
    // Better Auth 1.7.30 getSession returns { session, user } with
    // session.id/token (verified via ctx7 /better-auth/better-auth
    // "auth.api.getSession return shape session id token" and the
    // installed @better-auth/core session schema types).
    const session = await getAuth(getServerEnv()).api.getSession({ headers });
    return await listMySessionsCore(getDb(), {
      userId: user.id,
      currentSessionId: session?.session.id ?? null
    });
  } catch (error) {
    logger.warn('session list failed', {
      errorName: error instanceof Error ? error.name : 'UnknownError'
    });
    throw new Error('Could not load sessions.', { cause: error });
  }
});

export const revokeMySessionFn = createServerFn({ method: 'POST' })
  .validator(z.object({ sessionId: z.string().min(1) }))
  .handler(async ({ data }) => {
    const user = await requireSessionUser(getRequest().headers);
    try {
      return await revokeMySessionCore(getDb(), { userId: user.id, sessionId: data.sessionId });
    } catch (error) {
      logger.warn('session revoke failed', {
        errorName: error instanceof Error ? error.name : 'UnknownError'
      });
      throw new Error('Could not revoke this session.', { cause: error });
    }
  });

export const updateMyProfileFn = createServerFn({ method: 'POST' })
  .validator(z.object({ name: z.string().trim().min(1).max(MAX_PROFILE_NAME_LENGTH) }))
  .handler(async ({ data }) => {
    const user = await requireSessionUser(getRequest().headers);
    try {
      const updated = await updateMyProfileCore(getDb(), { userId: user.id, name: data.name });
      return { ...user, name: updated.name };
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (message.startsWith('Invalid ')) {
        throw new Error('Invalid request parameters.', { cause: error });
      }
      logger.warn('profile update failed', {
        errorName: error instanceof Error ? error.name : 'UnknownError'
      });
      throw new Error('Could not update your profile.', { cause: error });
    }
  });

export const exportMyDataFn = createServerFn({ method: 'POST' })
  .validator(z.object({ format: z.enum(['json', 'csv']) }))
  .handler(async ({ data }) => {
    const user = await requireSessionUser(getRequest().headers);
    try {
      return await exportMyDataCore(getDb(), { userId: user.id, format: data.format });
    } catch (error) {
      logger.warn('data export failed', {
        errorName: error instanceof Error ? error.name : 'UnknownError'
      });
      throw new Error('Could not export your data.', { cause: error });
    }
  });

export const deleteMyAccountFn = createServerFn({ method: 'POST' }).handler(async () => {
  const user = await requireSessionUser(getRequest().headers);
  try {
    return await deleteMyAccountCore(getDb(), { userId: user.id });
  } catch (error) {
    logger.warn('account deletion failed', {
      errorName: error instanceof Error ? error.name : 'UnknownError'
    });
    throw new Error('Could not delete your account.', { cause: error });
  }
});
