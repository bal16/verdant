import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, useNavigate } from '@tanstack/react-router';

import PageContainer from '@/components/layout/page-container';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CashflowSummary } from '@/features/dashboard/components/cashflow-summary';
import { MonthNavigator } from '@/features/dashboard/components/month-navigator';
import { parseMonthSearch } from '@/features/dashboard/lib/search';
import { useBrowserTimeZone } from '@/features/dashboard/lib/use-browser-time-zone';
import { useDocumentTitle } from '@/features/dashboard/lib/use-document-title';
import { overviewQueryOptions } from '@/features/overview/api/queries';
import { currentMonthInTimeZone, formatIDR, instantForViewedMonth } from '@/lib/format';
import { useLocaleCopy } from '@/lib/locale-context';

export const Route = createFileRoute('/dashboard/overview')({
  validateSearch: (search: Record<string, unknown>) => {
    const month = parseMonthSearch(search.month);
    return month ? { month } : {};
  },
  head: () => ({
    meta: [{ title: 'SpendSense: Overview' }]
  }),
  component: OverviewPage
});

function OverviewPage() {
  const { copy, locale } = useLocaleCopy();
  useDocumentTitle(copy.overview.documentTitle);
  const navigate = useNavigate();
  const timeZone = useBrowserTimeZone();
  const { month: monthParam } = Route.useSearch();
  // Re-validated defensively: validateSearch omits (not strips)
  // invalid keys, so a tampered month can survive into useSearch().
  const viewedMonth =
    parseMonthSearch(monthParam) ?? (timeZone ? currentMonthInTimeZone(timeZone) : undefined);
  // Memoized: for the current month the injected instant is "now",
  // and a fresh now per render would change the query key forever.
  const at = React.useMemo(
    () => (viewedMonth && timeZone ? instantForViewedMonth(viewedMonth, timeZone) : undefined),
    [viewedMonth, timeZone]
  );

  const query = useQuery({
    ...overviewQueryOptions({
      // '' placeholder only while disabled (null tz = not ready); never sent.
      timeZone: timeZone ?? '',
      ...(at ? { at } : {})
    }),
    enabled: Boolean(timeZone && viewedMonth && at)
  });

  const data = query.data;

  return (
    <PageContainer
      pageTitle={copy.overview.title}
      pageDescription={copy.overview.subtitle}
      pageHeaderAction={
        viewedMonth ? (
          <MonthNavigator
            month={viewedMonth}
            timeZone={timeZone}
            locale={locale}
            onMonthChange={(month) =>
              void navigate({ to: '/dashboard/overview', search: { month } })
            }
          />
        ) : undefined
      }
      isLoading={query.isPending}
    >
      {query.isError ? (
        <div className='flex flex-col items-start gap-3'>
          <p role='alert' className='text-sm text-destructive'>
            {copy.common.loadFailed}
          </p>
          <Button type='button' variant='outline' onClick={() => void query.refetch()}>
            {copy.common.retry}
          </Button>
        </div>
      ) : data ? (
        <div className='flex flex-col gap-4'>
          <Card>
            <CardHeader>
              <CardTitle>{copy.overview.totalBalance}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className='text-3xl font-bold tracking-tight tabular-nums'>
                {formatIDR(data.totalBalanceIdr, locale)}
              </p>
            </CardContent>
          </Card>

          <CashflowSummary
            current={data.currentPeriod}
            previous={data.previousPeriod}
            currentLabel={copy.overview.currentPeriod}
            previousLabel={copy.overview.previousPeriod}
            locale={locale}
          />

          <section className='flex flex-col gap-3'>
            <h3 className='text-base font-medium'>{copy.overview.walletsTitle}</h3>
            {data.wallets.length === 0 ? (
              <p className='text-sm text-muted-foreground'>{copy.overview.noWallets}</p>
            ) : (
              <div className='grid gap-3 sm:grid-cols-2 lg:grid-cols-3'>
                {data.wallets.map((wallet) => (
                  <Card key={wallet.id}>
                    <CardHeader>
                      <CardTitle className='flex items-center gap-2'>
                        <span
                          aria-hidden='true'
                          className='inline-flex size-6 items-center justify-center rounded-md bg-primary/10 text-xs font-semibold text-primary'
                        >
                          {wallet.name.slice(0, 1).toUpperCase()}
                        </span>
                        <span className='truncate'>{wallet.name}</span>
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className='text-lg font-semibold tabular-nums'>
                        {formatIDR(wallet.balanceIdr, locale)}
                      </p>
                      <p className='text-xs text-muted-foreground'>
                        {wallet.type === 'bank'
                          ? copy.overview.walletTypeBank
                          : wallet.type === 'e-wallet'
                            ? copy.overview.walletTypeEWallet
                            : copy.overview.walletTypeCash}
                      </p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}
    </PageContainer>
  );
}
