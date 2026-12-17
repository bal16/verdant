import { createServerFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import { z } from 'zod';

import { createLogger } from '@/lib/logger';
import { requireSessionUser } from '@/server/auth/session.server';
import { getDb } from '@/server/db/client.server';
import { createMyTokenCore, listMyTokensCore, revokeMyTokenCore } from './tokens.server';

const logger = createLogger('ApiTokensFn');

// Thin server-function adapters over the cores in tokens.server.ts.
// This file is imported by the client route, so it must not reference
// .server modules outside these handlers (TanStack Start import
// protection enforces that at build time); the type re-exports below
// are erased at compile time.
//
// Session resolution happens BEFORE the try block (Task 12/13
// pattern): anonymous callers get requireSessionUser's 401 untouched.
// Inside the try, errors are mapped to fixed generic messages and
// logged by error name only. Token material must never reach a log:
// the create success path is the only place a plaintext token exists,
// it is returned to the caller once and never logged.

export type { CreatedToken, McpTokenScope, TokenSummary } from './tokens.server';

// Client-safe mirror of the server's name limit (the authoritative check
// lives in @/server/mcp/token.server); the route uses it for maxLength
// and localized validation before submitting.
export const MAX_TOKEN_NAME_LENGTH = 60;

// Shape checks only; tokens.server.ts re-validates authoritatively
// (trim, max length, scope enum, positive integer days).
const tokenNameSchema = z.string().trim().min(1).max(MAX_TOKEN_NAME_LENGTH);
const tokenScopeSchema = z.enum(['read', 'read_write']);
const expiresInDaysSchema = z.number().int().positive().nullable();

export const listMyTokensFn = createServerFn({ method: 'GET' }).handler(async () => {
  const user = await requireSessionUser(getRequest().headers);
  try {
    return await listMyTokensCore(getDb(), { userId: user.id });
  } catch (error) {
    logger.warn('token list failed', {
      errorName: error instanceof Error ? error.name : 'UnknownError'
    });
    throw new Error('Could not load API tokens.', { cause: error });
  }
});

export const createMyTokenFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      name: tokenNameSchema,
      scope: tokenScopeSchema,
      expiresInDays: expiresInDaysSchema
    })
  )
  .handler(async ({ data }) => {
    const user = await requireSessionUser(getRequest().headers);
    try {
      return await createMyTokenCore(getDb(), { userId: user.id, ...data });
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (message.startsWith('Invalid ')) {
        logger.warn('token create rejected', {
          errorName: error instanceof Error ? error.name : 'UnknownError'
        });
        throw new Error('Invalid request parameters.', { cause: error });
      }
      logger.warn('token create failed', {
        errorName: error instanceof Error ? error.name : 'UnknownError'
      });
      throw new Error('Could not create this token.', { cause: error });
    }
  });

export const revokeMyTokenFn = createServerFn({ method: 'POST' })
  .validator(z.object({ id: z.string().trim().min(1) }))
  .handler(async ({ data }) => {
    const user = await requireSessionUser(getRequest().headers);
    try {
      return await revokeMyTokenCore(getDb(), { userId: user.id, id: data.id });
    } catch (error) {
      logger.warn('token revoke failed', {
        errorName: error instanceof Error ? error.name : 'UnknownError'
      });
      throw new Error('Could not revoke this token.', { cause: error });
    }
  });
