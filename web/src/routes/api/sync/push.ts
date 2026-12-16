import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';

import { getSessionUser } from '@/server/auth/session.server';
import { getDb } from '@/server/db/client.server';
import { applySyncPush } from '@/server/sync/apply-push.server';
import { syncPayloadSchema } from '@/server/sync/sync-contract';

const pushBodySchema = z.object({
  deviceId: z.string().min(1),
  changes: syncPayloadSchema
});

// POST /api/sync/push — mobile sync push (server route, plain HTTP).
// The userId always comes from the session, never from the body.
// Validation and failure responses carry a bare error shape: financial
// payload content is never echoed back.
export const Route = createFileRoute('/api/sync/push')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const sessionUser = await getSessionUser(request.headers);
        if (!sessionUser) {
          return Response.json({ error: 'Unauthorized' }, { status: 401 });
        }

        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return Response.json({ error: 'Invalid request' }, { status: 400 });
        }

        const parsed = pushBodySchema.safeParse(body);
        if (!parsed.success) {
          return Response.json({ error: 'Invalid request' }, { status: 400 });
        }

        try {
          const result = await applySyncPush(getDb(), {
            userId: sessionUser.id,
            deviceId: parsed.data.deviceId,
            changes: parsed.data.changes
          });
          return Response.json(result);
        } catch {
          return Response.json({ error: 'Internal error' }, { status: 500 });
        }
      }
    }
  }
});
