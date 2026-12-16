import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';

import { resolvePostSignInRedirect } from '@/features/auth/lib/redirect';

export const Route = createFileRoute('/auth')({
  // Where to go after signing in, set by the dashboard guard. Kept raw
  // (unknown) at the layout level; both the bounce below and the sign-in
  // page validate it through `resolvePostSignInRedirect` so only
  // same-origin paths are ever followed.
  // Pass the raw string through untouched (absent stays absent): the
  // router canonical-redirects whenever validateSearch transforms the
  // raw search, and an identity mapping avoids a hop on every sign-in
  // URL that carries no redirect yet.
  validateSearch: (search: Record<string, unknown>) =>
    typeof search.redirect === 'string' ? { redirect: search.redirect } : {},
  beforeLoad: ({ context, search }) => {
    if (context.user) {
      throw redirect({ href: resolvePostSignInRedirect(search.redirect) });
    }
  },
  component: AuthLayout
});

function AuthLayout() {
  return <Outlet />;
}
