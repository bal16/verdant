import { and, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';

import type { Db } from '../../db/client.server';
import { categories, mcpDrafts, transactions, wallets } from '../../db/schema';
import { applySyncPush } from '../../sync/apply-push.server';
import { recalculateUserWalletBalances } from '../../sync/recalculate.server';
import { syncPayloadSchema } from '../../sync/sync-contract';
import type { McpToolContext, McpToolResult } from './read-tools';

// Domain rules mirrored from the mobile transaction entry path:
// - hooks/useTransactionForm.ts:63-68 (isValid): transfer needs a source AND
//   a distinct target wallet; income/expense need a wallet AND a category.
// - hooks/useTransactionForm.ts:146-154 (handleSave): transfers send no
//   category; every other type sends the selected category.
// - components/transactions/category-selector.tsx:39-41: the category list is
//   filtered to the transaction type, so a picked category always matches.
// - db/validation.ts:27-33 (createTransactionSchema): amount is a positive
//   integer IDR value, walletId is required, type is the three-way enum.
// - services/ledger.service.ts:16-33: transfers move money source -> target,
//   so both wallets must be real and owned by the caller.
// The MCP schema below enforces the shape/rule half; the handler enforces the
// ownership and category-type half against the database.

const DRAFT_TTL_MS = 10 * 60 * 1000;

const textResult = (payload: unknown): McpToolResult => ({
  content: [{ type: 'text', text: JSON.stringify(payload) }]
});

const errorResult = (message: string): McpToolResult => ({
  content: [{ type: 'text', text: message }],
  isError: true
});

// One generic message for every wallet/category lookup miss, so a foreign
// row and a nonexistent row are indistinguishable (no existence oracle).
const OWNERSHIP_ERROR = 'Wallet or category not found.';

// Built-in Zod messages are replaced by the field name: they can quote the
// rejected value, and tool errors never echo financial input. Custom messages
// are authored above without any input; the ISO datetime message is also ours
// (schema `error` option) and is the only invalid_format issue here.
const invalidInputMessage = (error: z.ZodError): string => {
  const parts = new Set<string>();
  for (const issue of error.issues) {
    parts.add(
      issue.code === 'custom' || issue.code === 'invalid_format'
        ? issue.message
        : issue.path.join('.') || 'input'
    );
  }
  return `Invalid input: ${[...parts].join('; ')}.`;
};

export const mcpProposeTransactionSchema = z
  .object({
    type: z.enum(['income', 'expense', 'transfer']),
    amountIdr: z.number().int().positive().describe('Amount in whole IDR (integer > 0).'),
    walletId: z.string().min(1).describe('Source wallet id.'),
    categoryId: z
      .string()
      .min(1)
      .optional()
      .describe('Category id: required for income/expense, not allowed for transfers.'),
    targetWalletId: z
      .string()
      .min(1)
      .optional()
      .describe('Destination wallet id: required for transfers, must differ from walletId.'),
    notes: z.string().max(500).optional(),
    transactionDateISO: z.iso
      .datetime({
        offset: true,
        error:
          'transactionDateISO must be a full ISO timestamp with offset (e.g. 2026-12-17T10:30:00+07:00), not a date-only or local value'
      })
      .optional()
      .describe('Transaction instant; defaults to now.')
  })
  .superRefine((value, ctx) => {
    if (value.type === 'transfer') {
      if (value.targetWalletId === undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['targetWalletId'],
          message: 'targetWalletId is required for transfers'
        });
      } else if (value.targetWalletId === value.walletId) {
        ctx.addIssue({
          code: 'custom',
          path: ['targetWalletId'],
          message: 'targetWalletId must differ from walletId'
        });
      }
      if (value.categoryId !== undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['categoryId'],
          message: 'categoryId is not allowed for transfers'
        });
      }
      return;
    }
    if (value.categoryId === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['categoryId'],
        message: 'categoryId is required for income and expense'
      });
    }
  });

const findWallet = async (ctx: McpToolContext, walletId: string) => {
  const [row] = await ctx.db
    .select({ id: wallets.id, name: wallets.name })
    .from(wallets)
    .where(and(eq(wallets.userId, ctx.auth.userId), eq(wallets.id, walletId)));
  return row;
};

const findCategory = async (ctx: McpToolContext, categoryId: string) => {
  const [row] = await ctx.db
    .select({ id: categories.id, name: categories.name, type: categories.type })
    .from(categories)
    .where(and(eq(categories.userId, ctx.auth.userId), eq(categories.id, categoryId)));
  return row;
};

// Phase one of the two-phase write: validate, check ownership, and park a
// 10-minute draft. No transaction or wallet row is written here.
export const proposeTransactionTool = async (
  ctx: McpToolContext,
  input: unknown
): Promise<McpToolResult> => {
  const parsed = mcpProposeTransactionSchema.safeParse(input);
  if (!parsed.success) {
    return errorResult(invalidInputMessage(parsed.error));
  }
  const data = parsed.data;

  try {
    const wallet = await findWallet(ctx, data.walletId);
    if (!wallet) {
      return errorResult(OWNERSHIP_ERROR);
    }

    const targetWallet =
      data.type === 'transfer' && data.targetWalletId !== undefined
        ? await findWallet(ctx, data.targetWalletId)
        : undefined;
    if (data.type === 'transfer' && !targetWallet) {
      return errorResult(OWNERSHIP_ERROR);
    }

    const category = data.categoryId ? await findCategory(ctx, data.categoryId) : undefined;
    if (data.categoryId !== undefined && !category) {
      return errorResult(OWNERSHIP_ERROR);
    }
    if (category && data.type !== 'transfer' && category.type !== data.type) {
      return errorResult('Invalid categoryId: category type must match the transaction type.');
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + DRAFT_TTL_MS);
    const transactionId = crypto.randomUUID();
    const draftId = crypto.randomUUID();
    const { transactionDateISO, targetWalletId, notes: rawNotes, ...validatedFields } = data;
    const transactionDate = transactionDateISO ? new Date(transactionDateISO) : now;
    // Notes parity with mobile (hooks/useTransactionForm.ts:152): trim, and
    // a whitespace-only note is stored as absent instead of ''.
    const notes = rawNotes?.trim();

    // The payload keeps the MCP field names (camelCase, same shape as the sync
    // contract); confirm_transaction maps amountIdr onto the sync `amount`.
    // targetWalletId is stored only for transfers, mirroring handleSave
    // (hooks/useTransactionForm.ts:151) which sends null for every other type;
    // this also keeps an unvalidated wallet reference out of the draft.
    const payload = {
      ...validatedFields,
      ...(notes ? { notes } : {}),
      ...(data.type === 'transfer' && targetWalletId !== undefined ? { targetWalletId } : {}),
      transactionId,
      transactionDate: transactionDate.toISOString()
    };

    await ctx.db.insert(mcpDrafts).values({
      id: draftId,
      userId: ctx.auth.userId,
      tokenId: ctx.auth.tokenId,
      payload,
      createdAt: now,
      expiresAt,
      consumedAt: null
    });

    const route =
      targetWallet !== undefined
        ? ` from ${wallet.name} to ${targetWallet.name}`
        : ` from ${wallet.name}`;
    const categoryPart = category ? ` (${category.name})` : '';
    const summary = `Draft ${data.type} of ${data.amountIdr} IDR${route}${categoryPart} at ${transactionDate.toISOString()}. Nothing is saved yet: call confirm_transaction with draftId to post it.`;

    return textResult({ draftId, transactionId, summary, expiresAt: expiresAt.toISOString() });
  } catch {
    // Never surface SQL or driver text to the model.
    return errorResult('Tool failed: could not create draft.');
  }
};

// ---------------------------------------------------------------------------
// Phase two: confirm_transaction
// ---------------------------------------------------------------------------

// Shape propose_transaction writes into mcp_drafts.payload. Re-validated on
// read so a corrupted or legacy row is released as retryable instead of
// crashing the recovery path (which needs a transaction id to probe).
const storedDraftPayloadSchema = z.object({
  type: z.enum(['income', 'expense', 'transfer']),
  amountIdr: z.number().int().positive(),
  walletId: z.string().min(1),
  categoryId: z.string().min(1).optional(),
  targetWalletId: z.string().min(1).optional(),
  notes: z.string().optional(),
  transactionId: z.string().min(1),
  transactionDate: z.string().min(1)
});

export const mcpConfirmTransactionSchema = z.object({
  draftId: z.string().min(1).describe('Draft id returned by propose_transaction.')
});

// One generic message per outcome class. Expired, already-used and foreign
// drafts are indistinguishable on purpose (no ownership oracle), and a failed
// apply never echoes SQL, ids it did not return, or payload content.
const DRAFT_UNAVAILABLE_MESSAGE =
  'Draft not available: it may have expired, been used, or belong to another token. Nothing was posted; call propose_transaction to create a new draft.';
const CONFIRM_RETRY_MESSAGE =
  'Confirmation failed and nothing was saved; the draft was released. Retry confirm_transaction with the same draftId.';
// Distinct from CONFIRM_RETRY_MESSAGE: in this branch the transaction row IS
// already saved (only the balance is stale), so a model must not re-propose.
const CONFIRM_RECALC_RETRY_MESSAGE =
  'Transaction saved but balance recalculation failed; the draft was released. Retry confirm_transaction with the same draftId.';
const CONFIRM_FAILED_MESSAGE = 'Tool failed: could not confirm draft.';

// Internal marker so the tool wrapper can return these fixed messages while
// any unexpected driver error collapses to CONFIRM_FAILED_MESSAGE.
class ConfirmDraftError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfirmDraftError';
  }
}

interface ConfirmDraftDeps {
  // Test seam ONLY: the recovery recalculation can be made to fail to pin the
  // release-and-retry contract. Production callers never pass it.
  recalculate?: (db: Db, userId: string) => Promise<void>;
}

const releaseDraftClaim = async (
  db: Db,
  params: { userId: string; draftId: string }
): Promise<void> => {
  await db
    .update(mcpDrafts)
    .set({ consumedAt: null })
    .where(and(eq(mcpDrafts.id, params.draftId), eq(mcpDrafts.userId, params.userId)));
};

// Exported core (tests call it directly). The claim is ONE conditional UPDATE,
// so concurrent confirms of the same draft serialize in Postgres and exactly
// one wins; the fixed transaction id plus applySyncPush's upsert make a retry
// idempotent even after a partial failure.
//
// Failure contract (spec decision #11): a failed push checks whether the
// draft's transaction row exists. Exists -> the money is already saved, so
// recalculate and report success as recovered. Missing -> release the claim
// and report a retryable error. If the recovery recalculation itself fails the
// claim is released too: a consumed draft with a stale balance could never be
// repaired by a retry, while a released one retries the same fixed id (no
// duplicate possible).
export const confirmDraft = async (
  db: Db,
  params: { userId: string; tokenId: string; draftId: string },
  deps: ConfirmDraftDeps = {}
): Promise<{ transactionId: string; recovered: boolean }> => {
  const recalculate = deps.recalculate ?? recalculateUserWalletBalances;

  // Atomic claim: only this user's unused, unexpired draft for this token.
  // The expiry check uses the DATABASE clock while propose computed expiresAt
  // from the application clock, so the effective TTL is exact up to skew
  // between the two clocks.
  const [claimed] = await db
    .update(mcpDrafts)
    .set({ consumedAt: sql`now()` })
    .where(
      and(
        eq(mcpDrafts.id, params.draftId),
        eq(mcpDrafts.userId, params.userId),
        eq(mcpDrafts.tokenId, params.tokenId),
        isNull(mcpDrafts.consumedAt),
        sql`${mcpDrafts.expiresAt} > now()`
      )
    )
    .returning();

  if (!claimed) {
    throw new ConfirmDraftError(DRAFT_UNAVAILABLE_MESSAGE);
  }

  const parsedPayload = storedDraftPayloadSchema.safeParse(claimed.payload);
  if (!parsedPayload.success) {
    await releaseDraftClaim(db, params);
    throw new ConfirmDraftError(CONFIRM_RETRY_MESSAGE);
  }
  const payload = parsedPayload.data;

  try {
    const now = new Date();
    // ONE-row payload, exactly the shape mobile pushes: the draft's fixed id,
    // the stored fields, and no wallet/category items (they already exist).
    const changes = syncPayloadSchema.parse({
      transactions: [
        {
          id: payload.transactionId,
          walletId: payload.walletId,
          categoryId: payload.categoryId ?? null,
          targetWalletId: payload.targetWalletId ?? null,
          amount: payload.amountIdr,
          type: payload.type,
          notes: payload.notes ?? null,
          transactionDate: new Date(payload.transactionDate),
          syncedAt: null,
          createdAt: now,
          updatedAt: now
        }
      ]
    });

    await applySyncPush(db, {
      userId: params.userId,
      deviceId: `mcp:${params.tokenId}`,
      changes
    });
    return { transactionId: payload.transactionId, recovered: false };
  } catch {
    // The push is not atomic: the transaction row may be committed even when
    // a later step (recalc, revision bookkeeping) failed.
    const [existing] = await db
      .select({ id: transactions.id })
      .from(transactions)
      .where(
        and(eq(transactions.userId, params.userId), eq(transactions.id, payload.transactionId))
      );

    if (existing) {
      try {
        await recalculate(db, params.userId);
      } catch {
        await releaseDraftClaim(db, params);
        throw new ConfirmDraftError(CONFIRM_RECALC_RETRY_MESSAGE);
      }
      return { transactionId: payload.transactionId, recovered: true };
    }

    await releaseDraftClaim(db, params);
    throw new ConfirmDraftError(CONFIRM_RETRY_MESSAGE);
  }
};

export const confirmTransactionTool = async (
  ctx: McpToolContext,
  input: unknown
): Promise<McpToolResult> => {
  const parsed = mcpConfirmTransactionSchema.safeParse(input);
  if (!parsed.success) {
    return errorResult(invalidInputMessage(parsed.error));
  }

  try {
    const result = await confirmDraft(ctx.db, {
      userId: ctx.auth.userId,
      tokenId: ctx.auth.tokenId,
      draftId: parsed.data.draftId
    });
    const summary = result.recovered
      ? `Transaction ${result.transactionId} was already saved by an earlier attempt; wallet balances were recalculated.`
      : `Transaction ${result.transactionId} saved.`;
    return textResult({
      transactionId: result.transactionId,
      recovered: result.recovered,
      summary
    });
  } catch (error) {
    return errorResult(error instanceof ConfirmDraftError ? error.message : CONFIRM_FAILED_MESSAGE);
  }
};
