import { useEffect, useTransition } from 'react';
import { type ErrorComponentProps, useRouter } from '@tanstack/react-router';
import PageContainer from '@/components/layout/page-container';
import { createLogger } from '@/lib/logger';
import { ErrorState } from '@/components/status-states';

/**
 * Default error UI for routes below the root. Renders inside the dashboard
 * layout (sidebar and header stay usable) with a retry that re-runs loaders.
 */
export function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    createLogger('RouteError').error('route error', error);
  }, [error]);

  const retry = () => {
    startTransition(async () => {
      await router.invalidate();
      reset();
    });
  };

  return (
    <PageContainer>
      <ErrorState className='py-16' onRetry={retry} retrying={isPending} />
    </PageContainer>
  );
}
