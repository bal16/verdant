import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import * as schema from '../db/schema';
import {
  createInvite,
  findRedeemableInvite,
  normalizeInviteEmail,
  redeemInvite,
  revokeInvite
} from './invites.server';

describe('normalizeInviteEmail', () => {
  it('lowercases and trims', () => {
    expect(normalizeInviteEmail('  User.Name@Example.COM ')).toBe('user.name@example.com');
  });
});

const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();
const runPrefix = `invite-test-${process.pid}-${Date.now()}`;
const emailAt = (local: string) => `${local}@example.invalid`;
const userIdA = `${runPrefix}-user-a`;
const userIdB = `${runPrefix}-user-b`;

// The Better Auth databaseHooks cannot run without a real OAuth
// round-trip, so the hook logic is covered here at the service level
// the hooks delegate to: before-hook = findRedeemableInvite (reject
// when null), after-hook = redeemInvite. The Google E2E itself is a
// deferred checkpoint (see TEMPLATE.md §Auth).
describe.skipIf(!testDatabaseUrl)('invites service (TEST_DATABASE_URL)', () => {
  let pool: Pool;
  let db: NodePgDatabase<typeof schema>;

  beforeAll(async () => {
    pool = new Pool({ connectionString: testDatabaseUrl });
    db = drizzle(pool, { schema });
    await db.insert(schema.authUser).values([
      { id: userIdA, name: 'Invite Test A', email: `${userIdA}@example.invalid` },
      { id: userIdB, name: 'Invite Test B', email: `${userIdB}@example.invalid` }
    ]);
  });

  afterAll(async () => {
    await pool.query('delete from invites where email like $1', [`${runPrefix}%`]);
    await pool.query('delete from "user" where id in ($1, $2)', [userIdA, userIdB]);
    await pool.end();
  });

  it('rejects signup email without invite (findRedeemableInvite is null)', async () => {
    expect(await findRedeemableInvite(db, emailAt(`${runPrefix}-nobody`))).toBeNull();
  });

  it('lowercases the email on write', async () => {
    const invite = await createInvite(db, {
      email: emailAt(`${runPrefix}-MixedCase`),
      createdBy: 'test'
    });
    expect(invite.email).toBe(emailAt(`${runPrefix}-mixedcase`));
  });

  it('invite matching is case-insensitive', async () => {
    const email = emailAt(`${runPrefix}-CaseUser`);
    await createInvite(db, { email, createdBy: 'test' });
    const found = await findRedeemableInvite(db, emailAt(`${runPrefix}-caseuser`).toUpperCase());
    expect(found?.email).toBe(emailAt(`${runPrefix}-caseuser`));
  });

  it('redeems an invite exactly once', async () => {
    const email = emailAt(`${runPrefix}-once`);
    await createInvite(db, { email, createdBy: 'test' });

    const first = await redeemInvite(db, { email, userId: userIdA });
    expect(first?.redeemedByUserId).toBe(userIdA);
    expect(first?.redeemedAt).toBeInstanceOf(Date);

    // Second redemption (even under another user id / case) is a no-op:
    // the row still points at the first redeemer and is no longer
    // redeemable for a fresh signup.
    const second = await redeemInvite(db, {
      email: emailAt(`${runPrefix}-ONCE`),
      userId: userIdB
    });
    expect(second).toBeNull();
    expect(await findRedeemableInvite(db, email)).toBeNull();

    const rows = await pool.query<{ redeemed_by_user_id: string }>(
      'select redeemed_by_user_id from invites where email = $1',
      [email]
    );
    expect(rows.rows[0]?.redeemed_by_user_id).toBe(userIdA);
  });

  it('duplicate createInvite is idempotent (same row, case-insensitive)', async () => {
    const first = await createInvite(db, {
      email: emailAt(`${runPrefix}-dupe`),
      createdBy: 'test'
    });
    const second = await createInvite(db, {
      email: emailAt(`${runPrefix}-DUPE`),
      createdBy: 'test-again'
    });
    expect(second.id).toBe(first.id);

    const counted = await pool.query<{ n: string }>(
      'select count(*) as n from invites where lower(email) = $1',
      [emailAt(`${runPrefix}-dupe`)]
    );
    expect(Number(counted.rows[0]?.n)).toBe(1);
  });

  it('revokeInvite removes the invite so it is no longer redeemable', async () => {
    const invite = await createInvite(db, {
      email: emailAt(`${runPrefix}-revoke`),
      createdBy: 'test'
    });
    expect(await findRedeemableInvite(db, invite.email)).not.toBeNull();

    expect(await revokeInvite(db, { id: invite.id })).toBe(true);
    expect(await findRedeemableInvite(db, invite.email)).toBeNull();
    expect(await revokeInvite(db, { id: invite.id })).toBe(false);
  });
});
