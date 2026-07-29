import { defineRelations } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// ==========================================
// 1. TABLE: WALLETS
// ==========================================
export const Wallets = sqliteTable("wallets", {
  id: text("id")
    .primaryKey(),
  name: text("name").notNull(),
  type: text("type", { enum: ["cash", "bank", "e-wallet"] })
    .notNull()
    .default("cash"),
  icon: text("icon").notNull().default("wallet-outline"),
  balance: integer("balance").notNull().default(0),
  initialBalance: integer("initial_balance").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// ==========================================
// 2. TABLE: CATEGORIES
// ==========================================
export const Categories = sqliteTable("categories", {
  id: text("id")
    .primaryKey(),

  name: text("name").notNull(),
  type: text("type", { enum: ["income", "expense"] }).notNull(),
  icon: text("icon").notNull(),
  color: text("color").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// ==========================================
// 3. TABLE: TRANSACTIONS
// ==========================================
export const Transactions = sqliteTable("transactions", {
  id: text("id")
    .primaryKey(),
  walletId: text("wallet_id")
    .notNull()
    .references(() => Wallets.id, { onDelete: "cascade" }),
  categoryId: text("category_id")
    .references(() => Categories.id, { onDelete: "restrict" }),
  amount: integer("amount").notNull(),
  type: text("type", { enum: ["income", "expense", "transfer"] }).notNull(),
  targetWalletId: text("target_wallet_id")
    .references(() => Wallets.id, { onDelete: "cascade" }),
  notes: text("notes"),
  transactionDate: integer("transaction_date", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),

  syncedAt: integer("synced_at", { mode: "timestamp" }),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// ==========================================
// 4. TABLE: BUDGETS
// ==========================================
export const Budgets = sqliteTable("budgets", {
  id: text("id")
    .primaryKey(),
  categoryId: text("category_id")
    .notNull()
    .references(() => Categories.id, { onDelete: "cascade" }),
  amount: integer("amount").notNull(),
  period: text("period", { enum: ["daily", "weekly", "monthly"] })
    .notNull()
    .default("monthly"),
  startDate: integer("start_date", { mode: "timestamp" }).notNull(),
  endDate: integer("end_date", { mode: "timestamp" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// ==========================================
// 5. TABLE: TOMBSTONES
// ==========================================
export const Tombstones = sqliteTable("tombstones", {
  id: text("id").primaryKey(),
  tableName: text("table_name").notNull(),
  deletedAt: integer("deleted_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// ==========================================
// DRIZZLE RELATIONS
// ==========================================
export const walletsRelations = defineRelations(
  { wallets: Wallets, transactions: Transactions },
  (r) => ({
    transactions: {
      wallets: r.many.wallets({
        from: r.transactions.walletId,
        to: r.wallets.id,
      }),
    },
  }),
);

export const categoriesRelations = defineRelations(
  { categories: Categories, transactions: Transactions, budgets: Budgets },
  (r) => ({
    categories: {
      transactions: r.many.transactions({
        from: r.categories.id,
        to: r.transactions.categoryId,
      }),
      budgets: r.many.budgets({
        from: r.categories.id,
        to: r.budgets.categoryId,
      }),
    },
  }),
);

export const transactionsRelations = defineRelations(
  { transactions: Transactions, wallets: Wallets, categories: Categories },
  (r) => ({
    transactions: {
      wallet: r.one.wallets({
        from: r.transactions.walletId,
        to: r.wallets.id,
      }),
      category: r.one.categories({
        from: r.transactions.categoryId,
        to: r.categories.id,
      }),
    },
  }),
);

export const budgetsRelations = defineRelations(
  { budgets: Budgets, categories: Categories },
  (r) => ({
    budgets: {
      category: r.one.categories({
        from: r.budgets.categoryId,
        to: r.categories.id,
      }),
    },
  }),
);
