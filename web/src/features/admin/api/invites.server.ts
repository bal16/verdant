import { and, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';

import {
  createInvite as createInviteRecord,
  listInvites as listInviteRecords,
  normalizeInviteEmail,
  type Invite
} from '@/server/auth/invites.server';
import type { Db } from '@/server/db/client.server';
import * as schema from '@/server/db/schema';

// Server-only cores for admin invite management (spec decisions
// #2/#9). WHY a separate .server module (Task 12 read-services
// pattern): invites.functions.ts is imported by the client route, and
// TanStack Start's import protection denies .server imports used
// outside createServerFn handlers in client-reachable files. The
// functions file therefore only calls these cores from inside its
// handlers. Every core takes `db` explicitly so DB-gated tests
// exercise the exact code paths the server functions run.
//
// Return-shape decisions (the UI keys its toasts off these, never off
// thrown errors for expected outcomes):
// - create -> { invite, created }: the server createInvite core is
//   idempotent on the normalized email and returns the existing row
//   for a duplicate, indistinguishable from a fresh insert by itself.
//   The core therefore pre-checks existence so a duplicate resolves as
//   created:false (the 'already invited' info outcome, exactly one
//   stored row) instead of a stack/500. A concurrent double-submit
//   can race the pre-check and both report created:true, but the
//   unique lower(email) index still guarantees one row either way.
// - revoke -> { revoked, reason }: 'revoked' = an unredeemed row was
//   deleted; 'redeemed' = the row exists but is already redeemed and
//   was left intact; 'not-found' = no such id. All three are friendly
//   outcomes, none throws.

export interface AdminInviteRow {
  id: string;
  email: string;
  createdAtISO: string;
  redeemedAtISO: string | null;
  redeemed: boolean;
}

export interface CreateInviteResult {
  invite: AdminInviteRow;
  created: boolean;
}

export type RevokeInviteResult =
  | { revoked: true; reason: 'revoked' }
  | { revoked: false; reason: 'redeemed' | 'not-found' };

// Trim + lowercase first, then the Zod v4 top-level email schema
// (ctx7 /colinhacks/zod "z.email() top-level email schema v4":
// z.email() replaces the deprecated z.string().email()). This is the
// authoritative email validation for the admin surface: the server
// function validator only checks the input shape, and the UI form
// carries its own localized copy of the same checks. The auth
// invites core normalizes again on write, so lowercase storage holds
// even if a caller bypasses this schema.
export const inviteEmailSchema = z
  .string()
  .trim()
  .transform((value) => normalizeInviteEmail(value))
  .pipe(z.email());

const toIsoString = (value: Date | string): string =>
  value instanceof Date ? value.toISOString() : new Date(value).toISOString();

const toAdminInviteRow = (invite: Invite): AdminInviteRow => ({
  id: invite.id,
  email: invite.email,
  createdAtISO: toIsoString(invite.createdAt),
  redeemedAtISO: invite.redeemedAt ? toIsoString(invite.redeemedAt) : null,
  redeemed: invite.redeemedAt != null || invite.redeemedByUserId != null
});

export const listInvitesCore = async (db: Db): Promise<AdminInviteRow[]> => {
  const rows = await listInviteRecords(db);
  // The server core orders createdAt ASC; the admin list is
  // newest-first, so re-sort here with an id ASC tiebreak for equal
  // timestamps (Task 13 sessions pattern) to keep the order stable
  // between calls.
  return [...rows]
    .sort((a, b) => {
      const byCreatedAt =
        new Date(toIsoString(b.createdAt)).getTime() - new Date(toIsoString(a.createdAt)).getTime();
      if (byCreatedAt !== 0) return byCreatedAt;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    })
    .map(toAdminInviteRow);
};

export const createInviteCore = async (
  db: Db,
  params: { email: string; createdBy: string }
): Promise<CreateInviteResult> => {
  let email: string;
  try {
    email = inviteEmailSchema.parse(params.email);
  } catch {
    // 'Invalid ' prefix matches the Task 12/13 fns' error mapping so
    // the server function can surface a clean generic message
    // without echoing the rejected input.
    throw new Error('Invalid invite email.');
  }

  const existing = await db
    .select({ id: schema.invites.id })
    .from(schema.invites)
    .where(eq(sql`lower(${schema.invites.email})`, email))
    .limit(1);
  const invite = await createInviteRecord(db, { email, createdBy: params.createdBy });
  return { invite: toAdminInviteRow(invite), created: existing.length === 0 };
};

export const revokeInviteCore = async (
  db: Db,
  params: { id: string }
): Promise<RevokeInviteResult> => {
  const rows = await db
    .select()
    .from(schema.invites)
    .where(eq(schema.invites.id, params.id))
    .limit(1);
  const row = rows[0];
  if (!row) {
    return { revoked: false, reason: 'not-found' };
  }
  if (row.redeemedAt != null || row.redeemedByUserId != null) {
    return { revoked: false, reason: 'redeemed' };
  }

  // WHY a guarded delete instead of the server revokeInvite core: that
  // core deletes by id unconditionally, which could remove a row in
  // the window between the lookup above and the delete if it gets
  // redeemed concurrently. The IS NULL guards make the delete itself
  // unredeemed-only; a zero-row result is then re-read to report
  // whether the race redeemed it or it simply vanished.
  const deleted = await db
    .delete(schema.invites)
    .where(
      and(
        eq(schema.invites.id, params.id),
        isNull(schema.invites.redeemedAt),
        isNull(schema.invites.redeemedByUserId)
      )
    )
    .returning();
  if (deleted.length > 0) {
    return { revoked: true, reason: 'revoked' };
  }
  const after = await db
    .select({ id: schema.invites.id })
    .from(schema.invites)
    .where(eq(schema.invites.id, params.id))
    .limit(1);
  return { revoked: false, reason: after.length > 0 ? 'redeemed' : 'not-found' };
};
