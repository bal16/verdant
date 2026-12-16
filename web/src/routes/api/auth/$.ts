import { createFileRoute } from '@tanstack/react-router';

import { getAuth } from '@/server/auth/auth.server';
import { getServerEnv } from '@/server/db/client.server';

// Better Auth handler mount (TanStack Start server route): every
// /api/auth/* request delegates to the cached auth instance built
// from the single runtime-env accessor.
export const Route = createFileRoute('/api/auth/$')({
  server: {
    handlers: {
      GET: async ({ request }) => getAuth(getServerEnv()).handler(request),
      POST: async ({ request }) => getAuth(getServerEnv()).handler(request)
    }
  }
});
