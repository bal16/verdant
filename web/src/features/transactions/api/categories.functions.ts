import { createServerFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';

import { createLogger } from '@/lib/logger';
import { getDb } from '@/server/db/client.server';
import { requireSessionUser } from '@/server/auth/session.server';
import { listCategories } from '@/server/read/categories-read.server';

const logger = createLogger('CategoriesFn');

// Read-only adapter over the categories read service (full user
// category list for the transactions filter select). Anonymous
// callers fail closed with the 401 Response from
// `requireSessionUser` (page navigations never reach here: the
// dashboard guard redirects to sign-in first).
export const listCategoriesFn = createServerFn({ method: 'GET' }).handler(async () => {
  const user = await requireSessionUser(getRequest().headers);
  try {
    return await listCategories(getDb(), { userId: user.id });
  } catch (error) {
    // Fixed string + error name only: raw messages must not land in logs.
    logger.warn('categories read failed', {
      errorName: error instanceof Error ? error.name : 'UnknownError'
    });
    throw new Error('Could not load categories.', { cause: error });
  }
});
