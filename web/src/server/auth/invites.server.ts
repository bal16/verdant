import { and, asc, eq, isNull, sql } from 'drizzle-orm';

import type { Db } from '../db/client.server';
import { invites } from '../db/schema';

export type Invite = typeof invites.$inferSelect;

// Invite emails are matched case-insensitively everywhere: writes
// store the normalized form and lookups compare against lower(email)
// (backed by the invites_email_lower_unique index), so pre-existing
// mixed-case rows would still match.
export const normalizeInviteEmail = (email: string): string => email.trim().toLowerCase();

const lowerEmail = sql`lower(${invites.email})`;

export const listInvites = async (db: Db): Promise<Invite[]> =>
  db.select().from(invites).orderBy(asc(invites.createdAt), asc(invites.id));

// Idempotent on the normalized email: creating an invite for an
// address that already has one returns the existing row unchanged
// (the seed script relies on this to be safely re-runnable).
export const createInvite = async (
  db: Db,
  params: { email: string; createdBy: string }
): Promise<Invite> => {
  const email = normalizeInviteEmail(params.email);
  const inserted = await db
    .insert(invites)
    .values({
      id: crypto.randomUUID(),
      email,
      createdBy: params.createdBy
    })
    // Bare ON CONFLICT DO NOTHING: the only constraint this insert
    // can hit is the lower(email) unique index (the id is a fresh
    // UUID), and this Drizzle version rejects expression targets.
    .onConflictDoNothing()
    .returning();
  if (inserted[0]) {
    return inserted[0];
  }
  const existing = await db.select().from(invites).where(eq(lowerEmail, email)).limit(1);
  const row = existing[0];
  if (!row) {
    // The insert reported a conflict but no row is visible — that is
    // a database inconsistency, not a state callers can recover from.
    throw new Error('Invite insert conflicted but no existing invite was found.');
  }
  return row;
};

export const revokeInvite = async (db: Db, params: { id: string }): Promise<boolean> => {
  // Bare .returning(): the neon-http Db variant takes no selection.
  const deleted = await db.delete(invites).where(eq(invites.id, params.id)).returning();
  return deleted.length > 0;
};

// An invite is redeemable while neither redemption stamp is set.
// The Better Auth before-hook rejects signup when this returns null.
export const findRedeemableInvite = async (db: Db, email: string): Promise<Invite | null> => {
  const rows = await db
    .select()
    .from(invites)
    .where(
      and(
        eq(lowerEmail, normalizeInviteEmail(email)),
        isNull(invites.redeemedAt),
        isNull(invites.redeemedByUserId)
      )
    )
    .limit(1);
  return rows[0] ?? null;
};

// Atomic exactly-once redemption: the IS NULL guards are part of the
// UPDATE, so concurrent signups for the same invited email cannot
// both redeem — the loser gets null and the row keeps the winner.
export const redeemInvite = async (
  db: Db,
  params: { email: string; userId: string }
): Promise<Invite | null> => {
  const rows = await db
    .update(invites)
    .set({ redeemedByUserId: params.userId, redeemedAt: new Date() })
    .where(
      and(
        eq(lowerEmail, normalizeInviteEmail(params.email)),
        isNull(invites.redeemedAt),
        isNull(invites.redeemedByUserId)
      )
    )
    .returning();
  return rows[0] ?? null;
};
