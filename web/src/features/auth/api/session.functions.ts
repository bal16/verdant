import { createServerFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';

import { createLogger } from '@/lib/logger';
import { getSessionUser, type SessionUser } from '@/server/auth/session.server';

const logger = createLogger('AuthSession');

/**
 * The signed-in user, or null. Read by the root route's beforeLoad.
 * Never throws for anonymous requests: `getSessionUser` returns null
 * without a session, and a resolution failure (e.g. auth config or DB
 * hiccup) logs and also returns null so route guards fail closed
 * (redirect to sign-in) instead of erroring the whole app. Protected
 * server functions later use `requireSessionUser` and surface the 401.
 */
export const getCurrentUserFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<SessionUser | null> => {
    try {
      return await getSessionUser(getRequest().headers);
    } catch (error) {
      logger.warn('failed to resolve the current session user; treating the request as anonymous', {
        error: error instanceof Error ? error.message : 'unknown error'
      });
      return null;
    }
  }
);
