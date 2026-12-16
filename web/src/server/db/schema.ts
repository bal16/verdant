import { bigint, boolean, index, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

// Server mirror of the mobile SQLite schema (db/schema.ts at the repo
// root): same text cuid ids, integer IDR amounts and enum values, with
// `timestamptz` timestamps. Every domain row additionally carries the
// owning `userId` and a per-user monotonic `serverRevision` (pull
// cursor), and the auth tables follow the Better Auth Drizzle adapter
// shape (text ids, canonical user/session/account/verification tables)
// plus a `role` column that carries the admin flag for Task 4.

export const authUser = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  // Admin gate lives here ('admin' vs 'user'); Task 4 maps it onto its
  // SessionUser.isAdmin field once the adapter config is locked.
  role: text('role').notNull().default('user'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull()
});

export const authSession = pgTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: timestamp('expires_at').notNull(),
    token: text('token').notNull().unique(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => authUser.id, { onDelete: 'cascade' })
  },
  (table) => [index('session_user_id_idx').on(table.userId)]
);

export const authAccount = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => authUser.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at'),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
    scope: text('scope'),
    password: text('password'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull()
  },
  (table) => [index('account_user_id_idx').on(table.userId)]
);

export const authVerification = pgTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull()
  },
  (table) => [index('verification_identifier_idx').on(table.identifier)]
);

// Invite allowlist: an email may be redeemed once by the Google account
// that matches it. `createdBy` is free text (the seed script uses
// "seed"), so it deliberately carries no FK to the user table.
export const invites = pgTable('invites', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  createdBy: text('created_by').notNull(),
  redeemedByUserId: text('redeemed_by_user_id').references(() => authUser.id, {
    onDelete: 'set null'
  }),
  redeemedAt: timestamp('redeemed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
});

// Per-user monotonic counter behind serverRevision allocation. It is a
// standalone row keyed by user id (no FK) so the allocator stays a
// single atomic statement; account deletion (Task 13) removes it with
// the rest of the user's rows.
export const syncCounters = pgTable('sync_counters', {
  userId: text('user_id').primaryKey(),
  revision: bigint('revision', { mode: 'number' }).notNull().default(0)
});

export const wallets = pgTable(
  'wallets',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => authUser.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    type: text('type', { enum: ['cash', 'bank', 'e-wallet'] })
      .notNull()
      .default('cash'),
    icon: text('icon').notNull().default('wallet-outline'),
    balance: integer('balance').notNull().default(0),
    initialBalance: integer('initial_balance').notNull().default(0),
    serverRevision: bigint('server_revision', { mode: 'number' }).notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [index('wallets_user_id_server_revision_idx').on(table.userId, table.serverRevision)]
);

export const categories = pgTable(
  'categories',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => authUser.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    type: text('type', { enum: ['income', 'expense'] }).notNull(),
    icon: text('icon').notNull(),
    color: text('color').notNull(),
    serverRevision: bigint('server_revision', { mode: 'number' }).notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    index('categories_user_id_server_revision_idx').on(table.userId, table.serverRevision)
  ]
);

export const transactions = pgTable(
  'transactions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => authUser.id, { onDelete: 'cascade' }),
    walletId: text('wallet_id')
      .notNull()
      .references(() => wallets.id, { onDelete: 'restrict' }),
    categoryId: text('category_id').references(() => categories.id, { onDelete: 'restrict' }),
    amount: integer('amount').notNull(),
    type: text('type', { enum: ['income', 'expense', 'transfer'] }).notNull(),
    targetWalletId: text('target_wallet_id').references(() => wallets.id, {
      onDelete: 'restrict'
    }),
    notes: text('notes'),
    transactionDate: timestamp('transaction_date', { withTimezone: true }).defaultNow().notNull(),
    // Kept for payload parity with mobile; the server pull cursor is
    // serverRevision, never this column.
    syncedAt: timestamp('synced_at', { withTimezone: true }),
    serverRevision: bigint('server_revision', { mode: 'number' }).notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    index('transactions_user_id_server_revision_idx').on(table.userId, table.serverRevision),
    index('transactions_user_id_transaction_date_idx').on(table.userId, table.transactionDate)
  ]
);

export const budgets = pgTable(
  'budgets',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => authUser.id, { onDelete: 'cascade' }),
    categoryId: text('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'cascade' }),
    amount: integer('amount').notNull(),
    period: text('period', { enum: ['daily', 'weekly', 'monthly'] })
      .notNull()
      .default('monthly'),
    startDate: timestamp('start_date', { withTimezone: true }).notNull(),
    endDate: timestamp('end_date', { withTimezone: true }).notNull(),
    serverRevision: bigint('server_revision', { mode: 'number' }).notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [index('budgets_user_id_server_revision_idx').on(table.userId, table.serverRevision)]
);

// Tombstone identity mirrors mobile: `id` is the deleted record's id.
export const tombstones = pgTable(
  'tombstones',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => authUser.id, { onDelete: 'cascade' }),
    tableName: text('table_name').notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }).defaultNow().notNull(),
    serverRevision: bigint('server_revision', { mode: 'number' }).notNull().default(0)
  },
  (table) => [
    index('tombstones_user_id_server_revision_idx').on(table.userId, table.serverRevision)
  ]
);
