import { and, eq } from 'drizzle-orm';
import { z } from 'zod';

import { categories, mcpDrafts, wallets } from '../../db/schema';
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
