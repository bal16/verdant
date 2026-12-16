import { createFileRoute } from '@tanstack/react-router';
import PageContainer from '@/components/layout/page-container';

export const Route = createFileRoute('/dashboard/overview')({
  head: () => ({
    meta: [{ title: 'SpendSense: Overview' }]
  }),
  component: OverviewPage
});

// Empty shell placeholder: the template's demo analytics tiles were deleted
// with the demo surface, and real finance content arrives with the read-only
// dashboard pages. Money figures there must use `tabular-nums`.
function OverviewPage() {
  return (
    <PageContainer>
      <div className='flex flex-1 flex-col gap-4'>
        <div>
          <h2 className='text-2xl font-bold tracking-tight'>Welcome to SpendSense</h2>
          <p className='text-sm text-muted-foreground'>
            Your cloud dashboard shell is ready. Synced balances and activity will appear here.
          </p>
        </div>
      </div>
    </PageContainer>
  );
}
