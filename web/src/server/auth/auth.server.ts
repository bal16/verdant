import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError } from 'better-auth/api';
import { betterAuth } from 'better-auth';
import { eq } from 'drizzle-orm';

import { getDb, type Db } from '../db/client.server';
import * as schema from '../db/schema';
import { findRedeemableInvite, normalizeInviteEmail, redeemInvite } from './invites.server';

// Auth construction inputs, always built from getServerEnv() by
// callers (plan Task 4). createAuth itself never reads the
// environment; the secret arrives via config only.
export interface AuthConfig {
  databaseUrl: string;
  baseURL: string;
  betterAuthSecret: string;
  googleClientId: string;
  googleClientSecret: string;
  adminEmail?: string;
}

// Better Auth instance with Google-only social sign-in behind the
// invite allowlist. Adapter notes (verified against better-auth
// 1.7.30 types/docs, see TEMPLATE.md §Auth):
// - drizzleAdapter schema is keyed by model name
//   (user/session/account/verification), not by export name.
// - `transaction` stays off (the adapter default): the Neon HTTP
//   driver used on Workers has no interactive transactions, and the
//   hooks below are written as sequential idempotent statements.
export const createAuth = (config: AuthConfig, db?: Db) => {
  if (!config.googleClientId.trim() || !config.googleClientSecret.trim()) {
    throw new Error(
      'GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set to create the auth handler.'
    );
  }
  if (!config.betterAuthSecret.trim()) {
    throw new Error('BETTER_AUTH_SECRET must be set to create the auth handler.');
  }
  if (!config.baseURL.trim()) {
    throw new Error('BETTER_AUTH_URL (baseURL) must be set to create the auth handler.');
  }

  const database = db ?? getDb({ DATABASE_URL: config.databaseUrl });
  const adminEmail = config.adminEmail ? normalizeInviteEmail(config.adminEmail) : undefined;

  return betterAuth({
    baseURL: config.baseURL,
    secret: config.betterAuthSecret,
    database: drizzleAdapter(database, {
      provider: 'pg',
      schema: {
        user: schema.authUser,
        session: schema.authSession,
        account: schema.authAccount,
        verification: schema.authVerification
      }
    }),
    socialProviders: {
      google: {
        clientId: config.googleClientId,
        clientSecret: config.googleClientSecret
      }
    },
    user: {
      additionalFields: {
        // Server-owned admin flag: input:false keeps clients from
        // ever setting it; only the after-hook below promotes the
        // configured ADMIN_EMAIL account.
        role: {
          type: ['user', 'admin'],
          required: false,
          defaultValue: 'user',
          input: false
        }
      }
    },
    databaseHooks: {
      user: {
        create: {
          // Invite gate: signup is rejected unless an unredeemed
          // invite exists for the Google email (case-insensitive).
          before: async (user) => {
            const invite = await findRedeemableInvite(database, user.email);
            if (!invite) {
              throw new APIError('FORBIDDEN', {
                message: 'This email is not invited yet.'
              });
            }
            return { data: user };
          },
          // On account creation: redeem the invite exactly once and
          // promote the configured admin email to the admin role.
          after: async (user) => {
            await redeemInvite(database, { email: user.email, userId: user.id });
            if (adminEmail && normalizeInviteEmail(user.email) === adminEmail) {
              await database
                .update(schema.authUser)
                .set({ role: 'admin' })
                .where(eq(schema.authUser.id, user.id));
            }
          }
        }
      }
    }
  });
};

export type Auth = ReturnType<typeof createAuth>;

// Per-runtime instance cache: the auth handler and session helpers
// share one instance per distinct config instead of rebuilding the
// Better Auth context on every request.
let cachedAuth: Auth | undefined;
let cachedAuthKey: string | undefined;

export const getAuth = (config: AuthConfig): Auth => {
  const key = JSON.stringify([
    config.databaseUrl,
    config.baseURL,
    config.betterAuthSecret,
    config.googleClientId,
    config.googleClientSecret,
    config.adminEmail ?? ''
  ]);
  if (cachedAuth && cachedAuthKey === key) {
    return cachedAuth;
  }
  cachedAuth = createAuth(config);
  cachedAuthKey = key;
  return cachedAuth;
};
