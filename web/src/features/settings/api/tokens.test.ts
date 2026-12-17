import { eq } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import * as schema from '@/server/db/schema';
import { authenticateToken } from '@/server/mcp/token.server';
import { createMyTokenCore, listMyTokensCore, revokeMyTokenCore } from './tokens.server';

// WHY gated on TEST_DATABASE_URL: the runner points it at a throwaway
// database that is migrated for the run and dropped afterwards. The dev
// database (owner account) is never the target, and every seeded
// identity is unique per run.
const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();
const userSuffix = `${process.pid}-${Date.now()}`;
const userA = `tokens-test-a-${userSuffix}`;
const userB = `tokens-test-b-${userSuffix}`;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

describe.skipIf(!testDatabaseUrl)('api token cores (TEST_DATABASE_URL)', () => {
  let pool: Pool;
  let db: NodePgDatabase<typeof schema>;

  beforeAll(async () => {
    pool = new Pool({ connectionString: testDatabaseUrl });
    db = drizzle(pool, { schema });
    await db.insert(schema.authUser).values([
      { id: userA, name: 'Tokens Test A', email: `${userA}@example.invalid` },
      { id: userB, name: 'Tokens Test B', email: `${userB}@example.invalid` }
    ]);
  });

  afterAll(async () => {
    // Deleting the users cascades their tokens.
    await pool.query('delete from "user" where id in ($1, $2)', [userA, userB]);
    await pool.end();
  });

  it('lists only the caller tokens, newest first', async () => {
    const older = await createMyTokenCore(db, {
      userId: userA,
      name: 'Older token',
      scope: 'read',
      expiresInDays: null
    });
    const newer = await createMyTokenCore(db, {
      userId: userA,
      name: 'Newer token',
      scope: 'read_write',
      expiresInDays: 30
    });
    const other = await createMyTokenCore(db, {
      userId: userB,
      name: 'Other user token',
      scope: 'read',
      expiresInDays: null
    });

    // createToken timestamps come from the database clock; pin distinct,
    // ordered instants so "newest first" is deterministic.
    await db
      .update(schema.mcpTokens)
      .set({ createdAt: new Date('2026-01-01T00:00:00.000Z') })
      .where(eq(schema.mcpTokens.id, older.id));
    await db
      .update(schema.mcpTokens)
      .set({ createdAt: new Date('2026-02-01T00:00:00.000Z') })
      .where(eq(schema.mcpTokens.id, newer.id));
    await db
      .update(schema.mcpTokens)
      .set({ createdAt: new Date('2026-03-01T00:00:00.000Z') })
      .where(eq(schema.mcpTokens.id, other.id));

    const rows = await listMyTokensCore(db, { userId: userA });
    const seeded = rows.filter((row) => [older.id, newer.id, other.id].includes(row.id));

    expect(seeded.map((row) => row.id)).toEqual([newer.id, older.id]);
    expect(seeded[0]?.scope).toBe('read_write');
    expect(seeded[0]?.tokenLast4).toHaveLength(4);
    // The list shape never carries token material.
    expect(seeded[0]).not.toHaveProperty('plaintext');
    expect(seeded[0]).not.toHaveProperty('tokenHash');
  });

  it('create validates name and scope', async () => {
    await expect(
      createMyTokenCore(db, { userId: userA, name: '   ', scope: 'read', expiresInDays: null })
    ).rejects.toThrow('Invalid');
    await expect(
      createMyTokenCore(db, {
        userId: userA,
        name: 'x'.repeat(61),
        scope: 'read',
        expiresInDays: null
      })
    ).rejects.toThrow('Invalid');
    await expect(
      createMyTokenCore(db, {
        userId: userA,
        name: 'Bad scope',
        scope: 'admin' as never,
        expiresInDays: null
      })
    ).rejects.toThrow('Invalid');
    await expect(
      createMyTokenCore(db, { userId: userA, name: 'Bad expiry', scope: 'read', expiresInDays: 0 })
    ).rejects.toThrow('Invalid');
  });

  it('create computes expiresAt from days (null for Never) and returns the plaintext once', async () => {
    const before = Date.now();
    const expiring = await createMyTokenCore(db, {
      userId: userA,
      name: 'Expiring token',
      scope: 'read',
      expiresInDays: 30
    });
    const after = Date.now();

    expect(expiring.expiresAt).toBeInstanceOf(Date);
    expect(expiring.expiresAt?.getTime()).toBeGreaterThanOrEqual(before + 30 * MS_PER_DAY);
    expect(expiring.expiresAt?.getTime()).toBeLessThanOrEqual(after + 30 * MS_PER_DAY);

    const forever = await createMyTokenCore(db, {
      userId: userA,
      name: 'Forever token',
      scope: 'read_write',
      expiresInDays: null
    });
    expect(forever.expiresAt).toBeNull();
    expect(forever.plaintext.startsWith('sss_')).toBe(true);

    // The returned plaintext is the real credential...
    await expect(authenticateToken(db, forever.plaintext)).resolves.toEqual({
      userId: userA,
      tokenId: forever.id,
      scope: 'read_write'
    });
    // ...and it never appears in list data afterwards.
    const listed = await listMyTokensCore(db, { userId: userA });
    expect(JSON.stringify(listed)).not.toContain(forever.plaintext);
  });

  it("revoke: own true, other user's id false with row intact, second revoke false", async () => {
    const own = await createMyTokenCore(db, {
      userId: userA,
      name: 'Own token',
      scope: 'read',
      expiresInDays: null
    });
    const other = await createMyTokenCore(db, {
      userId: userB,
      name: 'Other token',
      scope: 'read',
      expiresInDays: null
    });

    await expect(revokeMyTokenCore(db, { userId: userA, id: own.id })).resolves.toEqual({
      revoked: true
    });
    await expect(revokeMyTokenCore(db, { userId: userA, id: own.id })).resolves.toEqual({
      revoked: false
    });

    await expect(revokeMyTokenCore(db, { userId: userA, id: other.id })).resolves.toEqual({
      revoked: false
    });
    const [otherRow] = await db
      .select()
      .from(schema.mcpTokens)
      .where(eq(schema.mcpTokens.id, other.id));
    expect(otherRow?.revokedAt).toBeNull();
  });
});
