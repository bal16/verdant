import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getSignInErrorMessageKey } from '@/features/auth/lib/sign-in-error';
import { resolvePostSignInRedirect } from '@/features/auth/lib/redirect';
import { authClient } from '@/lib/auth-client';
import { useLocaleCopy } from '@/lib/locale-context';

export const Route = createFileRoute('/auth/sign-in')({
  // `redirect` is sanitized to a same-origin path (open-redirect guard);
  // `error` is the raw Better Auth error code from the OAuth callback,
  // mapped to copy below rather than rendered directly.
  validateSearch: (search: Record<string, unknown>) => {
    const error =
      typeof search.error === 'string' && search.error.length > 0 ? search.error : undefined;
    // Absent stays absent (the component resolves the default): the
    // router canonical-redirects whenever validateSearch transforms the
    // raw search, so always injecting a default `redirect` would 307
    // every bare /auth/sign-in visit. A present-but-invalid value still
    // resolves to the default, which canonicalizes it away.
    const redirect =
      typeof search.redirect === 'string' && search.redirect.length > 0
        ? resolvePostSignInRedirect(search.redirect)
        : undefined;
    return {
      ...(redirect ? { redirect } : {}),
      ...(error ? { error } : {})
    };
  },
  head: () => ({
    meta: [{ title: 'SpendSense: Sign in' }, { name: 'robots', content: 'noindex, nofollow' }]
  }),
  component: SignInPage
});

function SignInPage() {
  const { copy } = useLocaleCopy();
  const authCopy = copy.auth;
  const { redirect: redirectParam, error } = Route.useSearch();
  const redirect = resolvePostSignInRedirect(redirectParam);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [submitFailed, setSubmitFailed] = useState(false);

  const errorCopy = error
    ? authCopy[getSignInErrorMessageKey(error)]
    : submitFailed
      ? authCopy.signInFailed
      : null;

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setSubmitFailed(false);
    // WHY errorCallbackURL is mandatory: the invite rejection carries the
    // EMAIL_NOT_INVITED code, and Better Auth only error-redirects when
    // that code is present — landing here as `/auth/sign-in?error=<code>`.
    // Without errorCallbackURL the browser ends up on the raw JSON error.
    // (`signIn.social` is the installed 1.7.x client shape for
    // POST /sign-in/social.) On success the browser navigates to Google,
    // so the pending state simply stays on screen.
    const { error: signInError } = await authClient.signIn.social({
      provider: 'google',
      callbackURL: redirect,
      errorCallbackURL: '/auth/sign-in'
    });
    if (signInError) {
      setIsSigningIn(false);
      setSubmitFailed(true);
    }
  };

  return (
    <main className='flex min-h-dvh items-center justify-center p-6'>
      <Card className='w-full max-w-sm'>
        <CardHeader>
          <CardTitle>{authCopy.signInTitle}</CardTitle>
          <CardDescription>{authCopy.signInSubtitle}</CardDescription>
        </CardHeader>
        <CardContent className='flex flex-col gap-4'>
          {errorCopy ? (
            <div
              role='alert'
              className='rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive'
            >
              {errorCopy}
            </div>
          ) : null}
          <Button
            type='button'
            size='lg'
            className='w-full'
            disabled={isSigningIn}
            onClick={() => void handleGoogleSignIn()}
          >
            {isSigningIn ? authCopy.signInSigningIn : authCopy.signInWithGoogle}
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
