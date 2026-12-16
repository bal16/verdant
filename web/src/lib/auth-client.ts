import { createAuthClient } from 'better-auth/react';

// Same-origin client: the Better Auth handler is mounted at `/api/auth/*`
// on this origin, so baseURL is the page origin (docs pattern: pass the
// server URL when it differs; here it never does). `window` is undefined
// during SSR, where this module only needs to be importable — no request
// is made from the server render.
export const authClient = createAuthClient({
  baseURL: typeof window !== 'undefined' ? window.location.origin : undefined
});
