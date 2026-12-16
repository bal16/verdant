import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Pie,
  PieChart,
  Sector,
  type PieSectorShapeProps,
  XAxis,
  YAxis
} from 'recharts';

import PageContainer from '@/components/layout/page-container';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig
} from '@/components/ui/chart';
import { CashflowSummary } from '@/features/dashboard/components/cashflow-summary';
import { MonthNavigator } from '@/features/dashboard/components/month-navigator';
import { parseMonthSearch } from '@/features/dashboard/lib/search';
import { useBrowserTimeZone } from '@/features/dashboard/lib/use-browser-time-zone';
import { useDocumentTitle } from '@/features/dashboard/lib/use-document-title';
import { analyticsQueryOptions } from '@/features/analytics/api/queries';
import {
  currentMonthInTimeZone,
  formatIDR,
  formatIDRCompact,
  formatSharePercent,
  formatWeekStartLabel,
  instantForViewedMonth
} from '@/lib/format';
import { useLocaleCopy } from '@/lib/locale-context';

export const Route = createFileRoute('/dashboard/analytics')({
  validateSearch: (search: Record<string, unknown>) => {
    const month = parseMonthSearch(search.month);
    return month ? { month } : {};
  },
  head: () => ({
    meta: [{ title: 'SpendSense: Analytics' }]
  }),
  component: AnalyticsPage
});

function AnalyticsPage() {
  const { copy, locale } = useLocaleCopy();
  useDocumentTitle(copy.analytics.documentTitle);
  const navigate = useNavigate();
  const timeZone = useBrowserTimeZone();
  const { month: monthParam } = Route.useSearch();
  // Re-validated defensively: validateSearch omits (not strips)
  // invalid keys, so a tampered month can survive into useSearch().
  const viewedMonth =
    parseMonthSearch(monthParam) ?? (timeZone ? currentMonthInTimeZone(timeZone) : undefined);
  const at = React.useMemo(
    () => (viewedMonth && timeZone ? instantForViewedMonth(viewedMonth, timeZone) : undefined),
    [viewedMonth, timeZone]
  );

  const query = useQuery({
    ...analyticsQueryOptions({ timeZone: timeZone ?? '', ...(at ? { at } : {}) }),
    enabled: Boolean(timeZone && viewedMonth && at)
  });

  const data = query.data;
  // Donut center total is the sum of the breakdown itself — never
  // cashflow expense, which also contains uncategorized expenses
  // that (by mobile parity) never appear in the breakdown.
  const breakdownTotal = data
    ? data.categoryBreakdown.reduce((sum, row) => sum + row.totalIdr, 0)
    : 0;

  const weeklyData =
    data && timeZone
      ? data.weeklyTrend.map((bucket) => ({
          week: formatWeekStartLabel(bucket.weekStartISO, timeZone, locale),
          incomeIdr: bucket.incomeIdr,
          expenseIdr: bucket.expenseIdr
        }))
      : [];

  const weekdayData = data
    ? data.weekdayExpenseTotalsIdr.map((total, index) => ({
        day: copy.analytics.weekdaysShort[index] ?? '',
        expenseIdr: total
      }))
    : [];

  const weeklyConfigLocalized: ChartConfig = {
    incomeIdr: { label: copy.common.income, color: '#10b981' },
    expenseIdr: { label: copy.common.expense, color: '#f43f5e' }
  };
  const weekdayConfigLocalized: ChartConfig = {
    expenseIdr: { label: copy.common.expense, color: '#f43f5e' }
  };
  // Recharts v3 shape render (Cell is deprecated): pick the slice
  // color by sector index from the breakdown row order.
  const pieShape = (props: PieSectorShapeProps) => (
    <Sector {...props} fill={data?.categoryBreakdown[props.index ?? 0]?.color ?? '#94a3b8'} />
  );

  return (
    <PageContainer
      pageTitle={copy.analytics.title}
      pageDescription={copy.analytics.subtitle}
      pageHeaderAction={
        viewedMonth ? (
          <MonthNavigator
            month={viewedMonth}
            timeZone={timeZone}
            locale={locale}
            onMonthChange={(month) =>
              void navigate({ to: '/dashboard/analytics', search: { month } })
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
              <CardTitle>{copy.analytics.weeklyTrend}</CardTitle>
            </CardHeader>
            <CardContent>
              <ChartContainer config={weeklyConfigLocalized} className='aspect-auto h-72 w-full'>
                <BarChart data={weeklyData} margin={{ left: 8, right: 8 }}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey='week' tickLine={false} axisLine={false} />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={72}
                    tickFormatter={(value: number) => formatIDRCompact(value, locale)}
                  />
                  <ChartTooltip
                    content={
                      <ChartTooltipContent
                        formatter={(value) =>
                          typeof value === 'number' ? formatIDR(value, locale) : String(value)
                        }
                      />
                    }
                  />
                  <Bar dataKey='incomeIdr' fill='var(--color-incomeIdr)' radius={4} />
                  <Bar dataKey='expenseIdr' fill='var(--color-expenseIdr)' radius={4} />
                </BarChart>
              </ChartContainer>
            </CardContent>
          </Card>

          <div className='grid gap-4 lg:grid-cols-2'>
            <Card>
              <CardHeader>
                <CardTitle>{copy.analytics.weekdayExpenses}</CardTitle>
              </CardHeader>
              <CardContent>
                <ChartContainer config={weekdayConfigLocalized} className='aspect-auto h-64 w-full'>
                  <BarChart data={weekdayData} margin={{ left: 8, right: 8 }}>
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey='day' tickLine={false} axisLine={false} />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      width={72}
                      tickFormatter={(value: number) => formatIDRCompact(value, locale)}
                    />
                    <ChartTooltip
                      content={
                        <ChartTooltipContent
                          formatter={(value) =>
                            typeof value === 'number' ? formatIDR(value, locale) : String(value)
                          }
                        />
                      }
                    />
                    <Bar dataKey='expenseIdr' fill='var(--color-expenseIdr)' radius={4} />
                  </BarChart>
                </ChartContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{copy.analytics.categoryBreakdown}</CardTitle>
                <p className='text-sm text-muted-foreground'>
                  {copy.analytics.categoryBreakdownDescription}
                </p>
              </CardHeader>
              <CardContent className='flex flex-col gap-4 sm:flex-row sm:items-center'>
                <div className='relative mx-auto h-56 w-56 shrink-0'>
                  <ChartContainer config={{}} className='aspect-auto h-full w-full'>
                    <PieChart>
                      <Pie
                        data={data.categoryBreakdown.map((row) => ({
                          name: row.name,
                          value: row.totalIdr
                        }))}
                        dataKey='value'
                        nameKey='name'
                        innerRadius='62%'
                        outerRadius='88%'
                        paddingAngle={1}
                        shape={pieShape}
                      />
                      <ChartTooltip
                        content={
                          <ChartTooltipContent
                            formatter={(value) =>
                              typeof value === 'number' ? formatIDR(value, locale) : String(value)
                            }
                          />
                        }
                      />
                    </PieChart>
                  </ChartContainer>
                  <div className='pointer-events-none absolute inset-0 flex flex-col items-center justify-center'>
                    <span className='text-xs text-muted-foreground'>{copy.analytics.total}</span>
                    <span className='text-lg font-bold tabular-nums'>
                      {formatIDR(breakdownTotal, locale)}
                    </span>
                  </div>
                </div>
                <div className='min-w-0 flex-1'>
                  {data.categoryBreakdown.length === 0 ? (
                    <p className='text-sm text-muted-foreground'>{copy.analytics.noCategoryData}</p>
                  ) : (
                    <ul className='flex flex-col gap-2'>
                      {data.categoryBreakdown.map((row) => {
                        const share =
                          breakdownTotal > 0 ? (row.totalIdr / breakdownTotal) * 100 : 0;
                        return (
                          <li
                            key={row.categoryId ?? row.name}
                            className='flex items-center gap-2 text-sm'
                          >
                            <span
                              aria-hidden='true'
                              className='size-2.5 shrink-0 rounded-full'
                              style={{ backgroundColor: row.color }}
                            />
                            <span className='min-w-0 flex-1 truncate'>{row.name}</span>
                            <span className='font-medium tabular-nums'>
                              {formatIDR(row.totalIdr, locale)}
                            </span>
                            <span className='w-14 text-right text-muted-foreground tabular-nums'>
                              {formatSharePercent(share, locale)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <CashflowSummary
            current={data.cashflow.current}
            previous={data.cashflow.previous}
            currentLabel={copy.analytics.currentPeriod}
            previousLabel={copy.analytics.previousPeriod}
            locale={locale}
          />
        </div>
      ) : null}
    </PageContainer>
  );
}
