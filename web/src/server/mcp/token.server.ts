import { and, desc, eq, gt, isNull, or, sql } from 'drizzle-orm';

import type { Db } from '../db/client.server';
import { mcpTokens } from '../db/schema';

export type McpTokenScope = 'read' | 'read_write';

export interface AuthenticatedToken {
  userId: string;
  tokenId: string;
  scope: McpTokenScope;
}

export interface CreatedToken {
  id: string;
  name: string;
  scope: McpTokenScope;
  expiresAt: Date | null;
  plaintext: string;
}

export interface TokenSummary {
  id: string;
  name: string;
  scope: McpTokenScope;
  tokenLast4: string;
  createdAt: string;
  expiresAt: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

const TOKEN_PREFIX = 'sss_';
// 32 random bytes -> 43 base64url chars; the prefix keeps tokens recognizable in logs/clients without revealing anything.
const TOKEN_RANDOM_BYTES = 32;
export const MAX_TOKEN_NAME_LENGTH = 60;
export const MAX_ACTIVE_TOKENS_PER_USER = 10;
// Sanity ceiling for caller-supplied expiry dates. The dashboard only offers
// days, but createToken is a public core: an unbounded integer overflows Date
// (Invalid Date) and would otherwise mint effectively immortal tokens. Ten
// years is far beyond any real choice, so anything later is a caller bug.
export const MAX_TOKEN_EXPIRY_MS = 10 * 365 * 24 * 60 * 60 * 1000;

const assertValidExpiry = (expiresAt: Date | null): void => {
  if (expiresAt === null) {
    return;
  }
  const time = expiresAt.getTime();
  if (!Number.isFinite(time)) {
    throw new Error('Invalid token expiry.');
  }
  if (time > Date.now() + MAX_TOKEN_EXPIRY_MS) {
    throw new Error('Invalid token expiry: at most 10 years in the future.');
  }
};

const toBase64Url = (bytes: Uint8Array): string => {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

// SHA-256 hex through Web Crypto (crypto.subtle): the same global exists on
// Cloudflare Workers, Bun and Node, so this module never imports node:crypto.
export const hashToken = async (rawToken: string): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(rawToken));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
};

// Tokens are looked up by their indexed hash equality, never compared
// value-by-value, so no constant-time comparison is needed here.
const isUsable = (row: { revokedAt: Date | null; expiresAt: Date | null }): boolean =>
  row.revokedAt === null && (row.expiresAt === null || row.expiresAt.getTime() > Date.now());

export const createToken = async (
  db: Db,
  params: { userId: string; name: string; scope: McpTokenScope; expiresAt: Date | null }
): Promise<CreatedToken> => {
  const name = params.name.trim();
  if (!name) {
    throw new Error('Token name is required.');
  }
  if (name.length > MAX_TOKEN_NAME_LENGTH) {
    throw new Error(`Token name must be at most ${MAX_TOKEN_NAME_LENGTH} characters.`);
  }
  // Cheap shape checks run before the active-token count query.
  assertValidExpiry(params.expiresAt);

  // The cap is advisory: two concurrent creates can both read the same
  // count before either inserts. A hard cap would need a per-user lock,
  // which is not worth it for a self-service token list.
  const activeCountRows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(mcpTokens)
    .where(
      and(
        eq(mcpTokens.userId, params.userId),
        isNull(mcpTokens.revokedAt),
        or(isNull(mcpTokens.expiresAt), gt(mcpTokens.expiresAt, new Date()))
      )
    );
  if ((activeCountRows[0]?.count ?? 0) >= MAX_ACTIVE_TOKENS_PER_USER) {
    throw new Error(`At most ${MAX_ACTIVE_TOKENS_PER_USER} active tokens are allowed per user.`);
  }

  const plaintext = `${TOKEN_PREFIX}${toBase64Url(crypto.getRandomValues(new Uint8Array(TOKEN_RANDOM_BYTES)))}`;
  const id = crypto.randomUUID();

  await db.insert(mcpTokens).values({
    id,
    userId: params.userId,
    name,
    tokenHash: await hashToken(plaintext),
    tokenLast4: plaintext.slice(-4),
    scope: params.scope,
    expiresAt: params.expiresAt
  });

  return { id, name, scope: params.scope, expiresAt: params.expiresAt, plaintext };
};

export const authenticateToken = async (
  db: Db,
  rawToken: string
): Promise<AuthenticatedToken | null> => {
  if (!rawToken.startsWith(TOKEN_PREFIX) || rawToken.length <= TOKEN_PREFIX.length) {
    return null;
  }

  const [row] = await db
    .select()
    .from(mcpTokens)
    .where(eq(mcpTokens.tokenHash, await hashToken(rawToken)))
    .limit(1);

  if (!row || !isUsable(row)) {
    return null;
  }
  return { userId: row.userId, tokenId: row.id, scope: row.scope };
};

// Revoked tokens stay listed (with `revokedAt`) so the settings page can
// show their status instead of silently dropping history.
export const listTokens = async (db: Db, params: { userId: string }): Promise<TokenSummary[]> => {
  const rows = await db
    .select()
    .from(mcpTokens)
    .where(eq(mcpTokens.userId, params.userId))
    .orderBy(desc(mcpTokens.createdAt), desc(mcpTokens.id));

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    scope: row.scope,
    tokenLast4: row.tokenLast4,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt?.toISOString() ?? null,
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
    revokedAt: row.revokedAt?.toISOString() ?? null
  }));
};

export const revokeToken = async (
  db: Db,
  params: { userId: string; id: string }
): Promise<{ revoked: boolean }> => {
  const revoked = await db
    .update(mcpTokens)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(mcpTokens.id, params.id),
        eq(mcpTokens.userId, params.userId),
        isNull(mcpTokens.revokedAt)
      )
    )
    .returning();
  return { revoked: revoked.length > 0 };
};

export const touchToken = async (db: Db, params: { tokenId: string }): Promise<void> => {
  await db
    .update(mcpTokens)
    .set({ lastUsedAt: new Date() })
    .where(eq(mcpTokens.id, params.tokenId));
};
