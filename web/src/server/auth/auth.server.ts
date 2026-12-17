import { expo } from '@better-auth/expo';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError } from 'better-auth/api';
import { betterAuth } from 'better-auth';
import { eq } from 'drizzle-orm';

import { createLogger } from '../../lib/logger';
import { getDb, type Db } from '../db/client.server';
import * as schema from '../db/schema';
import { findRedeemableInvite, normalizeInviteEmail, redeemInvite } from './invites.server';

const logger = createLogger('Auth');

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

// Single normalization point: createAuth validates AND passes the
// trimmed values onward (never the raw config), and getAuth keys
// its cache on the same normalized shape.
export const normalizeAuthConfig = (config: AuthConfig): AuthConfig => ({
  databaseUrl: config.databaseUrl.trim(),
  baseURL: config.baseURL.trim(),
  betterAuthSecret: config.betterAuthSecret.trim(),
  googleClientId: config.googleClientId.trim(),
  googleClientSecret: config.googleClientSecret.trim(),
  ...(config.adminEmail?.trim() ? { adminEmail: config.adminEmail.trim() } : {})
});

export const EMAIL_NOT_INVITED_CODE = 'EMAIL_NOT_INVITED';

// WHY the `code` matters (not cosmetic): Better Auth's OAuth
// callback only error-redirects when the thrown APIError carries a
// body code (`isAPIError(e) && e.body?.code` → redirectOnError;
// verified in better-auth@1.7.30 dist/api/routes/callback.mjs).
// That redirect targets the sign-in's errorCallbackURL persisted
// in OAuth state, falling back to `${baseURL}/error`, with
// ?error=<code> appended — Task 5 reads that param. Without
// `code` the callback rethrows and the browser lands on a raw
// 403 JSON body instead.
export const emailNotInvitedError = (): APIError =>
  new APIError('FORBIDDEN', {
    code: EMAIL_NOT_INVITED_CODE,
    message: 'This email is not invited yet.'
  });

// The user-create before-hook's testable core: reject signup unless
// an unredeemed invite exists for the email (case-insensitive).
export const assertInvitedForSignup = async (db: Db, email: string): Promise<void> => {
  const invite = await findRedeemableInvite(db, email);
  if (!invite) {
    throw emailNotInvitedError();
  }
};

// Better Auth instance with Google-only social sign-in behind the
// invite allowlist. Adapter notes (verified against better-auth
// 1.7.30 types/docs, see TEMPLATE.md §Auth):
// - drizzleAdapter schema is keyed by model name
//   (user/session/account/verification), not by export name.
// - `transaction` stays off (the adapter default): the Neon HTTP
//   driver used on Workers has no interactive transactions, and the
//   hooks below are written as sequential idempotent statements.
export const createAuth = (config: AuthConfig, db?: Db) => {
  const normalized = normalizeAuthConfig(config);
  if (!normalized.googleClientId || !normalized.googleClientSecret) {
    throw new Error(
      'GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set to create the auth handler.'
    );
  }
  if (!normalized.betterAuthSecret) {
    throw new Error('BETTER_AUTH_SECRET must be set to create the auth handler.');
  }
  if (!normalized.baseURL) {
    throw new Error('BETTER_AUTH_URL (baseURL) must be set to create the auth handler.');
  }

  const database = db ?? getDb({ DATABASE_URL: normalized.databaseUrl });
  const adminEmail = normalized.adminEmail
    ? normalizeInviteEmail(normalized.adminEmail)
    : undefined;

  return betterAuth({
    baseURL: normalized.baseURL,
    secret: normalized.betterAuthSecret,
    // Static config, not env: the mobile app's own deep-link scheme
    // (app.json expo.scheme). The Expo client redirects the OAuth
    // callback back into the app through it, and Better Auth only
    // redirects to trusted origins. In development the expo() plugin
    // additionally trusts the exp:// origin itself (verified in
    // @better-auth/expo 1.7.30 dist/index.js init()).
    trustedOrigins: ['spendsense://'],
    // WHY the Expo server plugin: the mobile client (expoClient) signs
    // in through /expo-authorization-proxy, which this plugin mounts,
    // and the plugin also overrides the expo-origin header and appends
    // the session cookie to the deep-link callback. Without it the
    // mobile Google sign-in cannot complete.
    plugins: [expo()],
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
        clientId: normalized.googleClientId,
        clientSecret: normalized.googleClientSecret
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
            await assertInvitedForSignup(database, user.email);
            return { data: user };
          },
          // On account creation: redeem the invite exactly once and
          // promote the configured admin email to the admin role.
          after: async (user) => {
            const redeemed = await redeemInvite(database, {
              email: user.email,
              userId: user.id
            });
            if (!redeemed) {
              // The user row already exists — throwing here would
              // not roll it back — so a missed redemption only
              // warn-logs (userId only, never email/payload) and
              // sign-in continues.
              logger.warn('invite redemption missed at user creation; continuing', {
                userId: user.id
              });
            }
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
  const normalized = normalizeAuthConfig(config);
  const key = JSON.stringify([
    normalized.databaseUrl,
    normalized.baseURL,
    normalized.betterAuthSecret,
    normalized.googleClientId,
    normalized.googleClientSecret,
    normalized.adminEmail ?? ''
  ]);
  if (cachedAuth && cachedAuthKey === key) {
    return cachedAuth;
  }
  cachedAuth = createAuth(normalized);
  cachedAuthKey = key;
  return cachedAuth;
};
