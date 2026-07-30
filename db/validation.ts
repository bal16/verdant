import { createInsertSchema } from "drizzle-orm/zod";
import { z } from "zod";
import { Budgets, Categories, Transactions, Wallets } from "./schema";

// ==========================================
// WALLETS
// ==========================================
export const createWalletSchema = createInsertSchema(Wallets, {
  name: z.string().min(1, { error: "Wallet name is required" }),
  balance: z.number().int(),
}).omit({ id: true });

export type CreateWalletInput = z.infer<typeof createWalletSchema>;

// ==========================================
// CATEGORIES
// ==========================================
export const createCategorySchema = createInsertSchema(Categories, {
  name: z.string().min(1, { error: "Category name is required" }),
}).omit({ id: true });

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;

// ==========================================
// TRANSACTIONS
// ==========================================
export const createTransactionSchema = createInsertSchema(Transactions, {
  amount: z.number().int().positive({ error: "Amount must be greater than 0" }),
  walletId: z.string().min(1, { error: "Wallet is required" }),
  categoryId: z.string().optional().nullable(),
  targetWalletId: z.string().optional().nullable(),
  type: z.enum(["income", "expense", "transfer"]),
}).omit({ id: true });

export type CreateTransactionInput = z.infer<typeof createTransactionSchema>;

// ==========================================
// BUDGETS
// ==========================================
export const createBudgetSchema = createInsertSchema(Budgets, {
  amount: z.number().int().positive({ error: "Budget amount must be greater than 0" }),
  categoryId: z.string().min(1, { error: "Category is required" }),
}).omit({ id: true });

export type CreateBudgetInput = z.infer<typeof createBudgetSchema>;
