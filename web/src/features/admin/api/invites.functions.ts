import { createServerFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import { z } from 'zod';

import { createLogger } from '@/lib/logger';
import { requireAdminUser, requireSessionUser } from '@/server/auth/session.server';
import { getDb } from '@/server/db/client.server';
import { createInviteCore, listInvitesCore, revokeInviteCore } from './invites.server';

const logger = createLogger('AdminInvitesFn');

// Thin server-function adapters over the cores in invites.server.ts
// (return shapes documented there). This file is imported by the
// client route, so it must not reference .server modules outside
// these handlers — TanStack Start's import protection enforces that
// at build time.
//
// Session + admin resolution happens BEFORE the try block (Task
// 12/13 pattern): anonymous callers get requireSessionUser's 401 and
// signed-in non-admins get requireAdminUser's 403, both untouched.
// Inside the try, errors are mapped to fixed generic messages and
// logged by error name only. Validator shapes follow the ctx7
// /websites/tanstack_start createServerFn guidance ("createServerFn
// validator handler method POST"): z.object(...) validators type the
// handler's `data`. Email format is checked at both layers: the
// validator here (trim + z.email() shape) and createInviteCore
// (authoritative trim/lowercase + format, mapping an invalid address
// to the generic 'Invalid request parameters.' outcome like
// updateMyProfileCore's name checks in Task 13).

// Type-only re-export for the client route's row rendering; erased
// at compile time, so no server code reaches the client bundle.
export type { AdminInviteRow, CreateInviteResult, RevokeInviteResult } from './invites.server';

export const listInvitesFn = createServerFn({ method: 'GET' }).handler(async () => {
  requireAdminUser(await requireSessionUser(getRequest().headers));
  try {
    return await listInvitesCore(getDb());
  } catch (error) {
    logger.warn('invite list failed', {
      errorName: error instanceof Error ? error.name : 'UnknownError'
    });
    throw new Error('Could not load invites.', { cause: error });
  }
});

export const createInviteFn = createServerFn({ method: 'POST' })
  .validator(z.object({ email: z.string().trim().min(1).pipe(z.email()) }))
  .handler(async ({ data }) => {
    const user = requireAdminUser(await requireSessionUser(getRequest().headers));
    try {
      return await createInviteCore(getDb(), { email: data.email, createdBy: user.id });
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (message.startsWith('Invalid ')) {
        throw new Error('Invalid request parameters.', { cause: error });
      }
      logger.warn('invite create failed', {
        errorName: error instanceof Error ? error.name : 'UnknownError'
      });
      throw new Error('Could not create this invite.', { cause: error });
    }
  });

export const revokeInviteFn = createServerFn({ method: 'POST' })
  .validator(z.object({ id: z.string().trim().min(1) }))
  .handler(async ({ data }) => {
    requireAdminUser(await requireSessionUser(getRequest().headers));
    try {
      return await revokeInviteCore(getDb(), { id: data.id });
    } catch (error) {
      logger.warn('invite revoke failed', {
        errorName: error instanceof Error ? error.name : 'UnknownError'
      });
      throw new Error('Could not revoke this invite.', { cause: error });
    }
  });
