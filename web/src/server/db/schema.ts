import { relations, sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex
} from 'drizzle-orm/pg-core';

// Server mirror of the mobile SQLite schema (db/schema.ts at the repo
// root): same text cuid ids, integer IDR amounts and enum values, with
// `timestamptz` timestamps. Every domain row additionally carries the
// owning `userId` and a per-user monotonic `serverRevision` (pull
// cursor). Domain primary keys are composite `(userId, id)` and
// cross-table references are composite FKs, so a client cuid id lives
// in its owner's namespace and can never reference another user's row.
// The auth tables follow the Better Auth Drizzle adapter
// shape (text ids, canonical user/session/account/verification tables)
// plus a `role` column that carries the admin flag for Task 4.

export const authUser = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
  // Admin gate lives here ('admin' vs 'user'); Task 4 maps it onto its
  // SessionUser.isAdmin field. Enum-typed per the Better Auth CLI
  // output (auth@1.7.30 generate, Task 4 diff); kept NOT NULL with a
  // DB default where the generated column is nullable — the adapter
  // always writes the additionalField defaultValue ('user') itself.
  role: text('role', { enum: ['user', 'admin'] })
    .notNull()
    .default('user')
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

// Adapter relations, mirroring the CLI-generated schema exports so the
// Drizzle adapter can resolve relation keys from the same schema object.
export const userRelations = relations(authUser, ({ many }) => ({
  sessions: many(authSession),
  accounts: many(authAccount)
}));

export const sessionRelations = relations(authSession, ({ one }) => ({
  user: one(authUser, {
    fields: [authSession.userId],
    references: [authUser.id]
  })
}));

export const accountRelations = relations(authAccount, ({ one }) => ({
  user: one(authUser, {
    fields: [authAccount.userId],
    references: [authUser.id]
  })
}));

// Invite allowlist: an email may be redeemed once by the Google account
// that matches it. Uniqueness is on lower(email) so case variants of
// the same address collide; Task 4 still lowercases on write.
// `createdBy` is free text (the seed script uses "seed"), so it
// deliberately carries no FK to the user table.
export const invites = pgTable(
  'invites',
  {
    id: text('id').primaryKey(),
    email: text('email').notNull(),
    createdBy: text('created_by').notNull(),
    redeemedByUserId: text('redeemed_by_user_id').references(() => authUser.id, {
      onDelete: 'set null'
    }),
    redeemedAt: timestamp('redeemed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [uniqueIndex('invites_email_lower_unique').on(sql`lower(${table.email})`)]
);

// Per-user monotonic counter behind serverRevision allocation. The FK
// only ties the counter row's lifetime to the user (cascade on delete);
// the allocator's upsert remains a single atomic statement.
export const syncCounters = pgTable('sync_counters', {
  userId: text('user_id')
    .primaryKey()
    .references(() => authUser.id, { onDelete: 'cascade' }),
  revision: bigint('revision', { mode: 'number' }).notNull().default(0)
});

// Allocation-block registry for push revision blocks (Task 9 pull
// safety). WHY: a push reserves its revision block before executing
// sequential writes, so without this registry a concurrent pull
// cannot tell a still-executing block (rows may yet commit at
// revisions inside it) from a permanently burned gap inside a
// finished block. Every production push allocates its block here in
// the SAME statement that advances the counter, executes its writes
// while refreshing `updatedAt` as a heartbeat, and marks the block
// `finished` when execution ends (success or failure). Pull treats
// only a fresh, still-`open` block as a barrier; a block whose
// heartbeat goes stale (crashed OR long-paused push — accepted v1
// residual, see revisions.server.ts) stops barring after the TTL,
// so an abandoned block can never stall pull forever. Heartbeat
// timestamps are database-clock `now()` on every write path, and
// pull compares freshness in SQL against the same clock; there is
// deliberately no `$onUpdate` app-clock callback on `updatedAt`.
// See pull.server.ts for the cursor invariants.
export const syncRevisionBlocks = pgTable(
  'sync_revision_blocks',
  {
    userId: text('user_id')
      .notNull()
      .references(() => authUser.id, { onDelete: 'cascade' }),
    blockStart: bigint('block_start', { mode: 'number' }).notNull(),
    blockEnd: bigint('block_end', { mode: 'number' }).notNull(),
    state: text('state', { enum: ['open', 'finished'] })
      .notNull()
      .default('open'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    // No $onUpdate app-clock callback: heartbeat/finish writes set
    // this explicitly to sql`now()` (revisions.server.ts), and the
    // allocate INSERT relies on the DB default above.
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.blockStart] }),
    index('sync_revision_blocks_user_state_start_idx').on(
      table.userId,
      table.state,
      table.blockStart
    )
  ]
);

export const wallets = pgTable(
  'wallets',
  {
    id: text('id').notNull(),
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
  (table) => [
    primaryKey({ columns: [table.userId, table.id] }),
    index('wallets_user_id_server_revision_idx').on(table.userId, table.serverRevision)
  ]
);

export const categories = pgTable(
  'categories',
  {
    id: text('id').notNull(),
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
    primaryKey({ columns: [table.userId, table.id] }),
    index('categories_user_id_server_revision_idx').on(table.userId, table.serverRevision)
  ]
);

export const transactions = pgTable(
  'transactions',
  {
    id: text('id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => authUser.id, { onDelete: 'cascade' }),
    walletId: text('wallet_id').notNull(),
    categoryId: text('category_id'),
    amount: integer('amount').notNull(),
    type: text('type', { enum: ['income', 'expense', 'transfer'] }).notNull(),
    targetWalletId: text('target_wallet_id'),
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
    primaryKey({ columns: [table.userId, table.id] }),
    // Composite FKs keep every reference inside the owner's namespace.
    // Nullable refs use the default MATCH SIMPLE: a NULL part (no
    // category / no target wallet) skips the check, while userId is
    // NOT NULL so a present reference must match the same user's row.
    foreignKey({
      name: 'transactions_user_id_wallet_id_fk',
      columns: [table.userId, table.walletId],
      foreignColumns: [wallets.userId, wallets.id]
    }).onDelete('restrict'),
    foreignKey({
      name: 'transactions_user_id_category_id_fk',
      columns: [table.userId, table.categoryId],
      foreignColumns: [categories.userId, categories.id]
    }).onDelete('restrict'),
    foreignKey({
      name: 'transactions_user_id_target_wallet_id_fk',
      columns: [table.userId, table.targetWalletId],
      foreignColumns: [wallets.userId, wallets.id]
    }).onDelete('restrict'),
    index('transactions_user_id_server_revision_idx').on(table.userId, table.serverRevision),
    index('transactions_user_id_transaction_date_idx').on(table.userId, table.transactionDate)
  ]
);

export const budgets = pgTable(
  'budgets',
  {
    id: text('id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => authUser.id, { onDelete: 'cascade' }),
    categoryId: text('category_id').notNull(),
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
  (table) => [
    primaryKey({ columns: [table.userId, table.id] }),
    foreignKey({
      name: 'budgets_user_id_category_id_fk',
      columns: [table.userId, table.categoryId],
      foreignColumns: [categories.userId, categories.id]
    }).onDelete('cascade'),
    index('budgets_user_id_server_revision_idx').on(table.userId, table.serverRevision)
  ]
);

// Tombstone identity mirrors mobile: `id` is the deleted record's id.
export const tombstones = pgTable(
  'tombstones',
  {
    id: text('id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => authUser.id, { onDelete: 'cascade' }),
    tableName: text('table_name').notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }).defaultNow().notNull(),
    serverRevision: bigint('server_revision', { mode: 'number' }).notNull().default(0)
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.id] }),
    index('tombstones_user_id_server_revision_idx').on(table.userId, table.serverRevision)
  ]
);

// --- MCP server state (personal access tokens, drafts, audit, rate limits) ---
//
// MCP clients authenticate with a bearer personal access token. Only the
// SHA-256 hash and the last four characters are stored: the plaintext value
// exists once in the create response and can never be recovered from here.
// Revocation is a soft `revokedAt` stamp so audit rows keep pointing at the
// token that produced them.
export const mcpTokens = pgTable(
  'mcp_tokens',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => authUser.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    tokenLast4: text('token_last4').notNull(),
    scope: text('scope', { enum: ['read', 'read_write'] }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true })
  },
  (table) => [index('mcp_tokens_user_id_idx').on(table.userId)]
);

// Two-phase write drafts: `propose_transaction` stores the validated payload
// and a pre-generated transaction id; `confirm_transaction` claims the row
// once (`consumedAt`) and applies it through the sync-push path. The 10-minute
// TTL bounds how long an unconfirmed proposal can live.
export const mcpDrafts = pgTable(
  'mcp_drafts',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => authUser.id, { onDelete: 'cascade' }),
    tokenId: text('token_id')
      .notNull()
      .references(() => mcpTokens.id, { onDelete: 'cascade' }),
    payload: jsonb('payload').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    consumedAt: timestamp('consumed_at', { withTimezone: true })
  },
  (table) => [index('mcp_drafts_expires_at_idx').on(table.expiresAt)]
);

// One row per MCP tool call. Metadata only by design (tool, status, row
// count, error name): financial payloads, notes and token material must
// never be written here. `tokenId` is set null on token deletion so audit
// history outlives the token it describes.
export const mcpAudit = pgTable(
  'mcp_audit',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => authUser.id, { onDelete: 'cascade' }),
    tokenId: text('token_id').references(() => mcpTokens.id, { onDelete: 'set null' }),
    tool: text('tool').notNull(),
    at: timestamp('at', { withTimezone: true }).defaultNow().notNull(),
    status: text('status', { enum: ['ok', 'error'] }).notNull(),
    rowCount: integer('row_count'),
    errorName: text('error_name')
  },
  (table) => [index('mcp_audit_user_id_at_idx').on(table.userId, table.at)]
);

// Fixed one-minute window counter per token. The composite PK is the
// upsert conflict target, so concurrent requests serialize on one row
// and the increment stays atomic across Worker isolates.
export const mcpRateLimits = pgTable(
  'mcp_rate_limits',
  {
    tokenId: text('token_id')
      .notNull()
      .references(() => mcpTokens.id, { onDelete: 'cascade' }),
    windowStart: timestamp('window_start', { withTimezone: true }).notNull(),
    count: integer('count').notNull().default(0)
  },
  (table) => [primaryKey({ columns: [table.tokenId, table.windowStart] })]
);
