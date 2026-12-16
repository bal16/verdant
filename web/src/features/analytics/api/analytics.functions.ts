import { createServerFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import { z } from 'zod';

import { createLogger } from '@/lib/logger';
import { getDb } from '@/server/db/client.server';
import { requireSessionUser } from '@/server/auth/session.server';
import { getAnalytics } from '@/server/read/analytics.server';

const logger = createLogger('AnalyticsFn');

// Read-only adapter over the Task 11 analytics service. Anonymous
// callers fail closed with the 401 Response from `requireSessionUser`
// (page navigations never reach here: the dashboard guard redirects
// to sign-in first). Invalid timezone input from the service is
// mapped to a clean generic error — no echoed value, no stack.
export const getAnalyticsFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      timeZone: z.string().min(1),
      at: z.string().min(1).optional()
    })
  )
  .handler(async ({ data }) => {
    const user = await requireSessionUser(getRequest().headers);
    try {
      return await getAnalytics(getDb(), {
        userId: user.id,
        timeZone: data.timeZone,
        ...(data.at ? { at: data.at } : {})
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (message.startsWith('Invalid ')) {
        throw new Error('Invalid request parameters.', { cause: error });
      }
      logger.warn('analytics read failed', {
        // Name only: raw service messages can embed caller-supplied
        // values (e.g. a rejected timezone string) that must not
        // land verbatim in logs.
        errorName: error instanceof Error ? error.name : 'UnknownError'
      });
      throw new Error('Could not load analytics data.', { cause: error });
    }
  });
