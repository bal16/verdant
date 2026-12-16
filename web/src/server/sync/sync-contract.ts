import { z } from 'zod';

// WHY this file exists: the sync contract is duplicated from the
// mobile `services/sync.module.ts` because that module is coupled to
// the expo-sqlite client (`db/client`) and cannot be imported
// server-side. Fields are copied 1:1 from the mobile
// `syncPayloadSchema`; parity is guarded by the shared fixture
// `fixtures/sample-payload.json` (parsed by sync-contract.test.ts
// here, and re-parsed with the mobile schema on the mobile side in
// Task 9). If the mobile schema changes, this copy must change too.

const dateSchema = z
  .union([z.string(), z.number(), z.date()])
  .transform((val) => (val instanceof Date ? val : new Date(val)))
  .refine((d) => !Number.isNaN(d.getTime()), { error: 'Invalid timestamp' });

const nullableDateSchema = dateSchema.nullable().optional();

const syncTableNameSchema = z.enum(['wallets', 'categories', 'transactions', 'budgets']);

const syncTombstoneSchema = z.object({
  id: z.string().min(1),
  tableName: syncTableNameSchema,
  deletedAt: dateSchema
});

const syncCategorySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  type: z.enum(['income', 'expense']),
  icon: z.string(),
  color: z.string(),
  createdAt: dateSchema,
  updatedAt: dateSchema
});

const syncWalletSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    type: z.enum(['cash', 'bank', 'e-wallet']),
    icon: z.string(),
    balance: z.number().int(),
    initialBalance: z.number().int().optional(),
    createdAt: dateSchema,
    updatedAt: dateSchema
  })
  .transform((w) => ({
    ...w,
    initialBalance: w.initialBalance ?? w.balance
  }));

const syncBudgetSchema = z.object({
  id: z.string().min(1),
  categoryId: z.string().min(1),
  amount: z.number().int().positive(),
  period: z.enum(['daily', 'weekly', 'monthly']),
  startDate: dateSchema,
  endDate: dateSchema,
  createdAt: dateSchema,
  updatedAt: dateSchema
});

const syncTransactionSchema = z.object({
  id: z.string().min(1),
  walletId: z.string().min(1),
  categoryId: z.string().nullable().optional(),
  amount: z.number().int().positive(),
  type: z.enum(['income', 'expense', 'transfer']),
  targetWalletId: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  transactionDate: dateSchema,
  syncedAt: nullableDateSchema,
  createdAt: dateSchema,
  updatedAt: dateSchema
});

export const syncPayloadSchema = z.object({
  tombstones: z.array(syncTombstoneSchema).optional().default([]),
  categories: z.array(syncCategorySchema).optional().default([]),
  wallets: z.array(syncWalletSchema).optional().default([]),
  budgets: z.array(syncBudgetSchema).optional().default([]),
  transactions: z.array(syncTransactionSchema).optional().default([]),
  exportedAt: z.string().optional()
});

export type SyncPayload = z.infer<typeof syncPayloadSchema>;
