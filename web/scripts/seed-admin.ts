// One-time admin bootstrap: inserts the invite for ADMIN_EMAIL so
// the first Google sign-in with that account redeems it and is
// promoted to role 'admin' by the auth after-hook. Idempotent —
// re-running returns the existing invite row unchanged. The email
// value itself is never printed.
import { createInvite } from '../src/server/auth/invites.server';
import { getDb, getServerEnv } from '../src/server/db/client.server';

const env = getServerEnv();
if (!env.adminEmail) {
  throw new Error('ADMIN_EMAIL is not set; cannot seed the admin invite.');
}

const db = getDb();
const invite = await createInvite(db, { email: env.adminEmail, createdBy: 'seed' });

console.log(
  `Admin invite ready (createdBy=seed, redeemed=${invite.redeemedAt !== null}). ` +
    'Next: sign in with Google using the ADMIN_EMAIL account — the first ' +
    'sign-in redeems the invite and grants the admin role.'
);

// getDb()'s pg pool keeps the event loop alive; exit explicitly.
process.exit(0);
