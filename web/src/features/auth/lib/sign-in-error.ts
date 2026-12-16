// WHY this duplicates a string literal: `EMAIL_NOT_INVITED_CODE` lives in
// `server/auth/auth.server.ts`, which is server-only (Better Auth + Drizzle)
// and must never enter the client bundle. The two stay in sync by convention
// and are pinned by tests on both sides.
const EMAIL_NOT_INVITED_CODE = 'EMAIL_NOT_INVITED';

export type SignInErrorMessageKey = 'signInNotInvited' | 'signInFailed';

/**
 * Maps the `?error=<code>` the OAuth callback lands on (Better Auth
 * `redirectOnError` appends the thrown APIError code) to an i18n key in
 * `lib/i18n.ts`. The invite rejection gets dedicated copy; every other
 * code (or a missing/garbled value) gets the generic sign-in failure.
 */
export const getSignInErrorMessageKey = (code: unknown): SignInErrorMessageKey =>
  code === EMAIL_NOT_INVITED_CODE ? 'signInNotInvited' : 'signInFailed';
