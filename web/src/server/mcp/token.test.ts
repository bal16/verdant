import { eq } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import * as schema from '../db/schema';
import { writeAudit } from './audit.server';
import { consumeRateLimit } from './rate-limit.server';
import {
  authenticateToken,
  createToken,
  listTokens,
  revokeToken,
  touchToken
} from './token.server';

const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();
const userSuffix = `${process.pid}-${Date.now()}`;
const userA = `mcp-test-a-${userSuffix}`;
const userB = `mcp-test-b-${userSuffix}`;
const userC = `mcp-test-c-${userSuffix}`;

const HEX_64 = /^[0-9a-f]{64}$/;

describe.skipIf(!testDatabaseUrl)('mcp token core (TEST_DATABASE_URL)', () => {
  let pool: Pool;
  let db: NodePgDatabase<typeof schema>;

  const tokenRow = async (id: string) => {
    const [row] = await db.select().from(schema.mcpTokens).where(eq(schema.mcpTokens.id, id));
    return row;
  };

  beforeAll(async () => {
    pool = new Pool({ connectionString: testDatabaseUrl });
    db = drizzle(pool, { schema });

    await db.insert(schema.authUser).values([
      { id: userA, name: 'MCP Test A', email: `${userA}@example.invalid` },
      { id: userB, name: 'MCP Test B', email: `${userB}@example.invalid` },
      { id: userC, name: 'MCP Test C', email: `${userC}@example.invalid` }
    ]);
  });

  afterAll(async () => {
    await pool.query('delete from "user" where id in ($1, $2, $3)', [userA, userB, userC]);
    await pool.end();
  });

  it('createToken returns sss_ plaintext and stores only hash + last4', async () => {
    const created = await createToken(db, {
      userId: userA,
      name: 'Dashboard token',
      scope: 'read',
      expiresAt: null
    });

    expect(created.plaintext.startsWith('sss_')).toBe(true);
    expect(created.id).toBeTruthy();

    const row = await tokenRow(created.id);
    expect(row.tokenHash).toMatch(HEX_64);
    expect(row.tokenHash).not.toBe(created.plaintext);
    expect(row.tokenLast4).toBe(created.plaintext.slice(-4));
    expect(row.scope).toBe('read');
    expect(row.expiresAt).toBeNull();
    expect(row.revokedAt).toBeNull();
    // The stored row is the whole contract: no plaintext column exists.
    expect(Object.keys(row)).not.toContain('plaintext');
    expect(Object.values(row)).not.toContain(created.plaintext);

    await expect(authenticateToken(db, created.plaintext)).resolves.toEqual({
      userId: userA,
      tokenId: created.id,
      scope: 'read'
    });
  });

  it('authenticateToken rejects unknown, malformed, revoked and expired tokens', async () => {
    await expect(authenticateToken(db, `sss_${'A'.repeat(43)}`)).resolves.toBeNull();
    await expect(authenticateToken(db, '')).resolves.toBeNull();
    await expect(authenticateToken(db, 'sss_')).resolves.toBeNull();
    await expect(authenticateToken(db, 'abc')).resolves.toBeNull();

    const revoked = await createToken(db, {
      userId: userA,
      name: 'Revoked token',
      scope: 'read',
      expiresAt: null
    });
    await expect(revokeToken(db, { userId: userA, id: revoked.id })).resolves.toEqual({
      revoked: true
    });
    await expect(authenticateToken(db, revoked.plaintext)).resolves.toBeNull();

    const expired = await createToken(db, {
      userId: userA,
      name: 'Expired token',
      scope: 'read',
      expiresAt: new Date(Date.now() - 60_000)
    });
    await expect(authenticateToken(db, expired.plaintext)).resolves.toBeNull();

    const forever = await createToken(db, {
      userId: userA,
      name: 'No expiry token',
      scope: 'read',
      expiresAt: null
    });
    await expect(authenticateToken(db, forever.plaintext)).resolves.toMatchObject({
      userId: userA,
      tokenId: forever.id
    });
  });

  it('round-trips both scopes', async () => {
    const read = await createToken(db, {
      userId: userA,
      name: 'Scope read',
      scope: 'read',
      expiresAt: null
    });
    const readWrite = await createToken(db, {
      userId: userA,
      name: 'Scope read_write',
      scope: 'read_write',
      expiresAt: null
    });

    await expect(authenticateToken(db, read.plaintext)).resolves.toMatchObject({ scope: 'read' });
    await expect(authenticateToken(db, readWrite.plaintext)).resolves.toMatchObject({
      scope: 'read_write'
    });
  });

  it('createToken validates the name (trimmed, non-empty, max 60)', async () => {
    const base = { userId: userA, scope: 'read' as const, expiresAt: null };

    await expect(createToken(db, { ...base, name: '   ' })).rejects.toThrow();
    await expect(createToken(db, { ...base, name: 'x'.repeat(61) })).rejects.toThrow();

    const created = await createToken(db, { ...base, name: `  ${'y'.repeat(60)}  ` });
    const row = await tokenRow(created.id);
    expect(row.name).toBe('y'.repeat(60));
  });

  it('createToken rejects an unparseable or absurdly distant expiry', async () => {
    const base = { userId: userA, scope: 'read' as const };

    await expect(
      createToken(db, { ...base, name: 'Bad expiry', expiresAt: new Date(Number.NaN) })
    ).rejects.toThrow(/Invalid token expiry/);
    await expect(
      createToken(db, {
        ...base,
        name: 'Far expiry',
        expiresAt: new Date(Date.now() + 11 * 365 * 24 * 60 * 60 * 1000)
      })
    ).rejects.toThrow(/Invalid token expiry/);

    const near = await createToken(db, {
      ...base,
      name: 'Near expiry',
      expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
    });
    expect((await tokenRow(near.id)).expiresAt).not.toBeNull();
  });

  it('createToken caps active tokens per user at 10', async () => {
    const base = { userId: userB, scope: 'read' as const, expiresAt: null };
    const created = [];
    for (let i = 0; i < 10; i += 1) {
      created.push(await createToken(db, { ...base, name: `Cap token ${i}` }));
    }

    await expect(createToken(db, { ...base, name: 'Cap token 10' })).rejects.toThrow();

    // Revoking one frees a slot: the cap counts only active tokens.
    await revokeToken(db, { userId: userB, id: created[0].id });
    await expect(createToken(db, { ...base, name: 'Cap token 11' })).resolves.toBeTruthy();
  });

  it('listTokens returns only the owner rows with summary fields', async () => {
    const created = await createToken(db, {
      userId: userA,
      name: 'Listed token',
      scope: 'read_write',
      expiresAt: null
    });

    const rows = await listTokens(db, { userId: userA });
    const ids = rows.map((row) => row.id);
    expect(ids).toContain(created.id);

    const otherUserRows = await listTokens(db, { userId: userB });
    expect(otherUserRows.map((row) => row.id)).not.toContain(created.id);

    const listed = rows.find((row) => row.id === created.id);
    expect(listed).toMatchObject({
      name: 'Listed token',
      scope: 'read_write',
      tokenLast4: created.plaintext.slice(-4),
      expiresAt: null,
      lastUsedAt: null,
      revokedAt: null
    });
    expect(new Date(listed?.createdAt ?? '').toISOString()).toBe(listed?.createdAt);

    // Newest first: timestamps never increase along the array.
    const times = rows.map((row) => new Date(row.createdAt).getTime());
    expect(times.every((time, position) => position === 0 || times[position - 1] >= time)).toBe(
      true
    );
  });

  it('revokeToken only revokes the owner active token', async () => {
    const mine = await createToken(db, {
      userId: userA,
      name: 'Revoke mine',
      scope: 'read',
      expiresAt: null
    });
    const theirs = await createToken(db, {
      userId: userC,
      name: 'Revoke theirs',
      scope: 'read',
      expiresAt: null
    });

    await expect(revokeToken(db, { userId: userA, id: theirs.id })).resolves.toEqual({
      revoked: false
    });
    expect((await tokenRow(theirs.id)).revokedAt).toBeNull();

    await expect(revokeToken(db, { userId: userA, id: mine.id })).resolves.toEqual({
      revoked: true
    });
    expect((await tokenRow(mine.id)).revokedAt).not.toBeNull();

    await expect(revokeToken(db, { userId: userA, id: mine.id })).resolves.toEqual({
      revoked: false
    });
  });

  it('touchToken stamps lastUsedAt', async () => {
    const created = await createToken(db, {
      userId: userA,
      name: 'Touched token',
      scope: 'read',
      expiresAt: null
    });
    expect((await tokenRow(created.id)).lastUsedAt).toBeNull();

    await touchToken(db, { tokenId: created.id });

    expect((await tokenRow(created.id)).lastUsedAt).not.toBeNull();
    const listed = (await listTokens(db, { userId: userA })).find((row) => row.id === created.id);
    expect(typeof listed?.lastUsedAt).toBe('string');
  });

  it('consumeRateLimit allows 60 per minute, denies the 61st, resets next minute', async () => {
    const token = await createToken(db, {
      userId: userC,
      name: 'Limit token',
      scope: 'read',
      expiresAt: null
    });
    const now = new Date('2026-01-02T03:04:30.000Z');

    for (let expected = 1; expected <= 60; expected += 1) {
      await expect(consumeRateLimit(db, { tokenId: token.id, now })).resolves.toEqual({
        allowed: true,
        count: expected
      });
    }
    await expect(consumeRateLimit(db, { tokenId: token.id, now })).resolves.toEqual({
      allowed: false,
      count: 61
    });

    const nextMinute = new Date(now.getTime() + 60_000);
    await expect(consumeRateLimit(db, { tokenId: token.id, now: nextMinute })).resolves.toEqual({
      allowed: true,
      count: 1
    });
  });

  it('consumeRateLimit windows are independent per token', async () => {
    const first = await createToken(db, {
      userId: userC,
      name: 'Independent first',
      scope: 'read',
      expiresAt: null
    });
    const second = await createToken(db, {
      userId: userC,
      name: 'Independent second',
      scope: 'read',
      expiresAt: null
    });
    const now = new Date('2026-02-03T04:05:06.000Z');

    await consumeRateLimit(db, { tokenId: first.id, now });
    await consumeRateLimit(db, { tokenId: first.id, now });

    await expect(consumeRateLimit(db, { tokenId: second.id, now })).resolves.toEqual({
      allowed: true,
      count: 1
    });
  });

  it('writeAudit inserts one metadata-only row and nulls tokenId after token deletion', async () => {
    const token = await createToken(db, {
      userId: userA,
      name: 'Audit token',
      scope: 'read',
      expiresAt: null
    });

    await writeAudit(db, {
      userId: userA,
      tokenId: token.id,
      tool: 'list_transactions',
      status: 'ok',
      rowCount: 3,
      errorName: null
    });
    await writeAudit(db, {
      userId: userA,
      tokenId: null,
      tool: 'unknown_tool',
      status: 'error',
      rowCount: null,
      errorName: 'UnknownToolError'
    });

    const rows = await db.select().from(schema.mcpAudit).where(eq(schema.mcpAudit.userId, userA));
    expect(rows).toHaveLength(2);

    const okRow = rows.find((row) => row.tool === 'list_transactions');
    expect(okRow).toMatchObject({
      tokenId: token.id,
      status: 'ok',
      rowCount: 3,
      errorName: null
    });
    // Metadata only: the audit row has no payload/financial columns at all.
    expect(new Set(Object.keys(okRow ?? {}))).toEqual(
      new Set(['id', 'userId', 'tokenId', 'tool', 'at', 'status', 'rowCount', 'errorName'])
    );

    const errorRow = rows.find((row) => row.tool === 'unknown_tool');
    expect(errorRow).toMatchObject({
      tokenId: null,
      status: 'error',
      errorName: 'UnknownToolError'
    });

    await db.delete(schema.mcpTokens).where(eq(schema.mcpTokens.id, token.id));
    const [afterDelete] = await db
      .select()
      .from(schema.mcpAudit)
      .where(eq(schema.mcpAudit.id, okRow?.id ?? ''));
    expect(afterDelete.tokenId).toBeNull();
  });
});
