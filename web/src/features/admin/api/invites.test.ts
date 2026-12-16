import { eq } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { requireAdminUser, type SessionUser } from '@/server/auth/session.server';
import * as schema from '@/server/db/schema';
import {
  createInviteCore,
  inviteEmailSchema,
  listInvitesCore,
  revokeInviteCore
} from './invites.server';

// WHY these cores are exercised only here: this suite is gated on
// TEST_DATABASE_URL, which the runner always points at the throwaway
// spendsense_test database. The dev database (owner account) is never
// the target, and every seeded identity/email is unique per run.
//
// Seam honesty (same as Task 12/13): the createServerFn handlers are
// not unit-callable outside a server request because they read the
// request via getRequest(). The fn-level admin gate is therefore
// tested at the exact guard helper every fn calls first
// (requireAdminUser in session.server.ts), and all invite behavior is
// tested through the exported cores in invites.server.ts that the
// handlers delegate to.
const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();
const userSuffix = `${process.pid}-${Date.now()}`;

const freshUserId = (label: string) => `invites-admin-${label}-${userSuffix}`;
const inviteEmail = (label: string) => `${label}-${userSuffix}@example.invalid`;
const inviteId = (label: string) => `invites-test-${label}-${userSuffix}`;

const adminUser: SessionUser = {
  id: 'admin-guard',
  email: 'admin-guard@example.invalid',
  name: 'Guard Admin',
  isAdmin: true
};
const nonAdminUser: SessionUser = {
  id: 'user-guard',
  email: 'user-guard@example.invalid',
  name: 'Guard User',
  isAdmin: false
};

const thrownResponseStatus = (call: () => unknown): number | null => {
  try {
    call();
    return null;
  } catch (error) {
    return error instanceof Response ? error.status : null;
  }
};

describe('requireAdminUser guard (the seam every invite fn calls first)', () => {
  it('returns an admin user unchanged', () => {
    expect(requireAdminUser(adminUser)).toBe(adminUser);
  });

  it('throws a 403 Response for a signed-in non-admin', () => {
    expect(thrownResponseStatus(() => requireAdminUser(nonAdminUser))).toBe(403);
  });
});

describe('inviteEmailSchema', () => {
  it('trims and lowercases a valid mixed-case email', () => {
    expect(inviteEmailSchema.parse('  Person@Example.INVALID  ')).toBe('person@example.invalid');
  });

  it('rejects invalid, empty, and blank emails', () => {
    expect(() => inviteEmailSchema.parse('not-an-email')).toThrow();
    expect(() => inviteEmailSchema.parse('')).toThrow();
    expect(() => inviteEmailSchema.parse('   ')).toThrow();
    expect(() => inviteEmailSchema.parse(`missing-at-${userSuffix}`)).toThrow();
  });
});

describe.skipIf(!testDatabaseUrl)('admin invite cores (TEST_DATABASE_URL)', () => {
  let pool: Pool;
  let db: NodePgDatabase<typeof schema>;

  const seedUser = async (userId: string, role: 'admin' | 'user' = 'user') => {
    await db.insert(schema.authUser).values({
      id: userId,
      name: `Invite Test ${userId}`,
      email: `${userId}@example.invalid`,
      role
    });
  };

  const seedInvite = async (
    label: string,
    overrides: Partial<typeof schema.invites.$inferInsert> = {}
  ) => {
    const id = inviteId(label);
    await db.insert(schema.invites).values({
      id,
      email: inviteEmail(label),
      createdBy: 'test-seed',
      ...overrides
    });
    return id;
  };

  const rowsByEmail = async (email: string) =>
    db.select().from(schema.invites).where(eq(schema.invites.email, email));

  beforeAll(async () => {
    pool = new Pool({ connectionString: testDatabaseUrl });
    db = drizzle(pool, { schema });
  });

  afterAll(async () => {
    await pool.query('delete from invites where email like $1', [`%-${userSuffix}@%`]);
    await pool.query('delete from "user" where id like $1', [`%-${userSuffix}`]);
    await pool.end();
  });

  it('create: mixed-case email is normalized to a lowercase stored row, created=true', async () => {
    const adminId = freshUserId('create-admin');
    await seedUser(adminId, 'admin');
    const email = inviteEmail('created');

    const result = await createInviteCore(db, {
      email: `  ${email.toUpperCase()}  `,
      createdBy: adminId
    });

    expect(result.created).toBe(true);
    expect(result.invite.email).toBe(email);
    expect(result.invite.redeemed).toBe(false);
    expect(result.invite.redeemedAtISO).toBeNull();

    const stored = await rowsByEmail(email);
    expect(stored).toHaveLength(1);
    expect(stored[0]?.email).toBe(email);
    expect(stored[0]?.createdBy).toBe(adminId);
  });

  it('create: duplicate normalized email returns the existing invite with created=false and exactly one row', async () => {
    const adminId = freshUserId('dup-admin');
    await seedUser(adminId, 'admin');
    const email = inviteEmail('duplicate');

    const first = await createInviteCore(db, { email, createdBy: adminId });
    const second = await createInviteCore(db, {
      email: email.toUpperCase(),
      createdBy: adminId
    });

    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.invite.id).toBe(first.invite.id);
    expect(second.invite.email).toBe(email);
    expect(await rowsByEmail(email)).toHaveLength(1);
  });

  it('create: duplicate of a redeemed invite also reports created=false and keeps the redeemed row', async () => {
    const adminId = freshUserId('dup-redeemed-admin');
    const redeemerId = freshUserId('dup-redeemer');
    await seedUser(adminId, 'admin');
    await seedUser(redeemerId);
    const redeemedAt = new Date('2026-02-02T00:00:00.000Z');
    const id = await seedInvite('dup-redeemed', {
      redeemedByUserId: redeemerId,
      redeemedAt
    });

    const result = await createInviteCore(db, {
      email: inviteEmail('dup-redeemed').toUpperCase(),
      createdBy: adminId
    });

    expect(result.created).toBe(false);
    expect(result.invite.id).toBe(id);
    expect(result.invite.redeemed).toBe(true);
    expect(result.invite.redeemedAtISO).toBe(redeemedAt.toISOString());
    expect(await rowsByEmail(inviteEmail('dup-redeemed'))).toHaveLength(1);
  });

  it('create: invalid email is rejected at the core and writes no row', async () => {
    const adminId = freshUserId('invalid-admin');
    await seedUser(adminId, 'admin');
    const marker = `invalid-invite-${userSuffix}`;

    await expect(createInviteCore(db, { email: marker, createdBy: adminId })).rejects.toThrow(
      'Invalid'
    );
    await expect(createInviteCore(db, { email: '   ', createdBy: adminId })).rejects.toThrow(
      'Invalid'
    );

    const stored = await db.select().from(schema.invites).where(eq(schema.invites.email, marker));
    expect(stored).toHaveLength(0);
  });

  it('revoke: unredeemed invite is deleted; redeemed refused with row intact; nonexistent is a friendly not-found', async () => {
    const adminId = freshUserId('revoke-admin');
    const redeemerId = freshUserId('revoke-redeemer');
    await seedUser(adminId, 'admin');
    await seedUser(redeemerId);

    const pendingId = await seedInvite('revoke-pending');
    expect(await revokeInviteCore(db, { id: pendingId })).toEqual({
      revoked: true,
      reason: 'revoked'
    });
    expect(
      await db.select().from(schema.invites).where(eq(schema.invites.id, pendingId))
    ).toHaveLength(0);

    const redeemedId = await seedInvite('revoke-redeemed', {
      redeemedByUserId: redeemerId,
      redeemedAt: new Date('2026-02-01T00:00:00.000Z')
    });
    // Capture the full stored row before the refused revoke: the
    // post-attempt row must deep-equal it (every column — email,
    // createdBy, redeemedByUserId, redeemedAt, createdAt — not just
    // the redemption stamp), pinning 'refused' as 'untouched'.
    const [rowBefore] = await db
      .select()
      .from(schema.invites)
      .where(eq(schema.invites.id, redeemedId));
    expect(rowBefore).toBeDefined();
    expect(await revokeInviteCore(db, { id: redeemedId })).toEqual({
      revoked: false,
      reason: 'redeemed'
    });
    const kept = await db.select().from(schema.invites).where(eq(schema.invites.id, redeemedId));
    expect(kept).toHaveLength(1);
    expect(kept[0]).toEqual(rowBefore);

    expect(await revokeInviteCore(db, { id: inviteId('revoke-missing') })).toEqual({
      revoked: false,
      reason: 'not-found'
    });
  });

  it('list: newest-first with id ASC tiebreak, redeemed mapping, and exact filtered counts', async () => {
    const adminId = freshUserId('list-admin');
    const redeemerId = freshUserId('list-redeemer');
    await seedUser(adminId, 'admin');
    await seedUser(redeemerId);

    // Insert the tie pair in REVERSE id order: without the id ASC
    // tiebreak the order of equal-createdAt rows is unspecified.
    const tieZId = await seedInvite('list-tie-z', {
      createdAt: new Date('2026-02-01T00:00:00.000Z')
    });
    const tieAId = await seedInvite('list-tie-a', {
      createdAt: new Date('2026-02-01T00:00:00.000Z')
    });
    const oldId = await seedInvite('list-old', {
      createdAt: new Date('2026-01-01T00:00:00.000Z')
    });
    const redeemedAt = new Date('2026-03-02T12:00:00.000Z');
    const newRedeemedId = await seedInvite('list-new-redeemed', {
      createdAt: new Date('2026-03-01T00:00:00.000Z'),
      redeemedByUserId: redeemerId,
      redeemedAt
    });

    const expectedIds = [newRedeemedId, tieAId, tieZId, oldId];
    const rows = (await listInvitesCore(db)).filter((row) => expectedIds.includes(row.id));

    expect(rows.map((row) => row.id)).toEqual(expectedIds);
    expect(rows).toHaveLength(4);

    const redeemedRow = rows[0];
    expect(redeemedRow?.redeemed).toBe(true);
    expect(redeemedRow?.redeemedAtISO).toBe(redeemedAt.toISOString());
    expect(redeemedRow?.createdAtISO).toBe('2026-03-01T00:00:00.000Z');

    const pendingRow = rows[3];
    expect(pendingRow?.redeemed).toBe(false);
    expect(pendingRow?.redeemedAtISO).toBeNull();
  });
});
