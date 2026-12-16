import { createFileRoute, redirect } from '@tanstack/react-router';

import { resolvePostSignInRedirect } from '@/features/auth/lib/redirect';

export const Route = createFileRoute('/auth/')({
  beforeLoad: ({ search }) => {
    throw redirect({
      to: '/auth/sign-in',
      search: { redirect: resolvePostSignInRedirect(search.redirect) }
    });
  }
});
