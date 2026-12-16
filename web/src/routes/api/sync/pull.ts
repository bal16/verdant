import { createFileRoute } from '@tanstack/react-router';

import { getSessionUser } from '@/server/auth/session.server';
import { getDb } from '@/server/db/client.server';
import { getSyncPull } from '@/server/sync/pull.server';

const DEFAULT_LIMIT = 500;
const MAX_LIMIT = 2000;

// Parses one query integer. Missing -> fallback; present but not a
// non-negative safe integer -> null (route answers 400). A limit
// above MAX_LIMIT is clamped by getSyncPull to MAX_LIMIT (documented
// choice: over-large limits degrade to the largest page instead of
// failing an otherwise valid sync); a limit of 0 is invalid input.
const parseQueryInteger = (
  raw: string | null,
  fallback: number
): { value: number } | { invalid: true } => {
  if (raw === null) {
    return { value: fallback };
  }
  if (!/^\d+$/.test(raw)) {
    return { invalid: true };
  }
  const value = Number(raw);
  return Number.isSafeInteger(value) ? { value } : { invalid: true };
};

// GET /api/sync/pull?sinceRevision=<n>&limit=<n> — mobile sync pull
// (server route, plain HTTP). The userId always comes from the
// session, never from the query. Dates in `changes` are Date objects
// server-side; Response.json serializes them to ISO strings, which
// the mobile importSyncData Zod schema accepts unchanged.
export const Route = createFileRoute('/api/sync/pull')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const sessionUser = await getSessionUser(request.headers);
        if (!sessionUser) {
          return Response.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const url = new URL(request.url);
        const since = parseQueryInteger(url.searchParams.get('sinceRevision'), 0);
        const limit = parseQueryInteger(url.searchParams.get('limit'), DEFAULT_LIMIT);
        if ('invalid' in since || 'invalid' in limit || limit.value < 1) {
          return Response.json({ error: 'Invalid request' }, { status: 400 });
        }

        try {
          const result = await getSyncPull(getDb(), {
            userId: sessionUser.id,
            sinceRevision: since.value,
            limit: Math.min(limit.value, MAX_LIMIT)
          });
          return Response.json(result);
        } catch {
          return Response.json({ error: 'Internal error' }, { status: 500 });
        }
      }
    }
  }
});
