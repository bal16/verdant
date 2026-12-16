import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, useNavigate } from '@tanstack/react-router';

import PageContainer from '@/components/layout/page-container';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { MonthNavigator } from '@/features/dashboard/components/month-navigator';
import { parseMonthSearch } from '@/features/dashboard/lib/search';
import {
  filledSegments,
  METER_PRIMARY_SEGMENTS,
  METER_SEGMENTS
} from '@/features/budgets/lib/meter';
import { useBrowserTimeZone } from '@/features/dashboard/lib/use-browser-time-zone';
import { useDocumentTitle } from '@/features/dashboard/lib/use-document-title';
import { budgetsProgressQueryOptions } from '@/features/budgets/api/queries';
import {
  currentMonthInTimeZone,
  fillTemplate,
  formatIDR,
  formatPercent,
  instantForViewedMonth
} from '@/lib/format';
import { useLocaleCopy } from '@/lib/locale-context';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/dashboard/budgets')({
  validateSearch: (search: Record<string, unknown>) => {
    const month = parseMonthSearch(search.month);
    return month ? { month } : {};
  },
  head: () => ({
    meta: [{ title: 'SpendSense: Budgets' }]
  }),
  component: BudgetsPage
});

// 10-segment meter replicating mobile: filled = ceil(percent/10)
// clamped to [0, 10] for DISPLAY (percent text stays uncapped; see
// features/budgets/lib/meter). Segment colors follow the service
// `status`: under -> segments 1-7 primary; near -> 8-10 warning when
// filled; over -> all filled segments rose (percent > 100% then
// fills all 10 anyway, so no special case is needed).

function segmentClassName(index: number, filled: boolean, status: string): string {
  if (!filled) {
    return 'bg-muted';
  }
  if (status === 'over') {
    return 'bg-rose-500';
  }
  if (index >= METER_PRIMARY_SEGMENTS) {
    return 'bg-amber-500';
  }
  return 'bg-primary';
}

function statusClassName(status: string): string {
  if (status === 'over') {
    return 'text-rose-600 dark:text-rose-400';
  }
  if (status === 'near') {
    return 'text-amber-600 dark:text-amber-400';
  }
  return 'text-primary';
}

function BudgetsPage() {
  const { copy, locale } = useLocaleCopy();
  useDocumentTitle(copy.budgets.documentTitle);
  const navigate = useNavigate();
  const timeZone = useBrowserTimeZone();
  const { month: monthParam } = Route.useSearch();
  // Re-validated defensively: validateSearch omits (not strips)
  // invalid keys, so a tampered month can survive into useSearch().
  const viewedMonth =
    parseMonthSearch(monthParam) ?? (timeZone ? currentMonthInTimeZone(timeZone) : undefined);
  // Memoized: a fresh "now" per render would change the query key forever.
  const nowISO = React.useMemo(
    () => (viewedMonth && timeZone ? instantForViewedMonth(viewedMonth, timeZone) : undefined),
    [viewedMonth, timeZone]
  );

  const query = useQuery({
    ...budgetsProgressQueryOptions({ timeZone: timeZone ?? '', nowISO: nowISO ?? '' }),
    enabled: Boolean(timeZone && viewedMonth && nowISO)
  });

  const periodLabel = (period: string): string => {
    if (period === 'daily') return copy.budgets.periodDaily;
    if (period === 'weekly') return copy.budgets.periodWeekly;
    if (period === 'monthly') return copy.budgets.periodMonthly;
    return period;
  };

  const statusLabel = (status: string): string => {
    if (status === 'near') return copy.budgets.statusNear;
    if (status === 'over') return copy.budgets.statusOver;
    return copy.budgets.statusUnder;
  };

  return (
    <PageContainer
      pageTitle={copy.budgets.title}
      pageDescription={copy.budgets.subtitle}
      pageHeaderAction={
        viewedMonth ? (
          <MonthNavigator
            month={viewedMonth}
            timeZone={timeZone}
            locale={locale}
            onMonthChange={(month) =>
              void navigate({ to: '/dashboard/budgets', search: { month } })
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
      ) : query.data ? (
        query.data.length === 0 ? (
          <p className='text-sm text-muted-foreground'>{copy.budgets.noBudgets}</p>
        ) : (
          <div className='grid gap-3 sm:grid-cols-2'>
            {query.data.map((budget) => {
              const filled = filledSegments(budget.percent);
              const remainingIdr = budget.amountIdr - budget.spentIdr;
              const remainingLabel =
                remainingIdr >= 0
                  ? fillTemplate(copy.budgets.remaining, {
                      amount: formatIDR(remainingIdr, locale)
                    })
                  : fillTemplate(copy.budgets.overBy, {
                      amount: formatIDR(-remainingIdr, locale)
                    });
              return (
                <Card key={budget.id}>
                  <CardHeader>
                    <CardTitle className='flex flex-wrap items-center gap-2'>
                      <span>{budget.categoryName}</span>
                      <Badge variant='secondary'>{periodLabel(budget.period)}</Badge>
                      <span
                        className={cn(
                          'ml-auto text-xs font-medium',
                          statusClassName(budget.status)
                        )}
                      >
                        {statusLabel(budget.status)}
                      </span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className='flex flex-col gap-3'>
                    <div
                      className='flex gap-1'
                      role='progressbar'
                      aria-valuenow={Math.round(budget.percent)}
                      aria-valuemin={0}
                      aria-valuemax={Math.max(100, Math.round(budget.percent))}
                      aria-label={budget.categoryName}
                    >
                      {Array.from({ length: METER_SEGMENTS }, (_, index) => (
                        <span
                          key={index}
                          className={cn(
                            'h-2.5 flex-1 rounded-full',
                            segmentClassName(index, index < filled, budget.status)
                          )}
                        />
                      ))}
                    </div>
                    <div className='flex flex-wrap items-baseline justify-between gap-2 text-sm'>
                      <span className='tabular-nums'>
                        <span className='font-semibold'>{formatIDR(budget.spentIdr, locale)}</span>
                        <span className='text-muted-foreground'>
                          {' '}
                          / {formatIDR(budget.amountIdr, locale)} {copy.budgets.ofLimit}
                        </span>
                      </span>
                      <span className='font-medium tabular-nums'>
                        {formatPercent(budget.percent, locale)}
                      </span>
                    </div>
                    <p className='text-sm text-muted-foreground'>{remainingLabel}</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )
      ) : null}
    </PageContainer>
  );
}
