import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { ArrowsLeftRightIcon } from '@phosphor-icons/react';

import PageContainer from '@/components/layout/page-container';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { MonthNavigator } from '@/features/dashboard/components/month-navigator';
import {
  parseMonthSearch,
  parsePositiveIntSearch,
  parseStringSearch,
  parseTypeSearch
} from '@/features/dashboard/lib/search';
import { useBrowserTimeZone } from '@/features/dashboard/lib/use-browser-time-zone';
import { analyticsQueryOptions } from '@/features/analytics/api/queries';
import { overviewQueryOptions } from '@/features/overview/api/queries';
import { transactionsQueryOptions } from '@/features/transactions/api/queries';
import {
  currentMonthInTimeZone,
  dayKeyInTimeZone,
  fillTemplate,
  formatDayLabel,
  formatIDR,
  formatTransactionDate,
  instantForViewedMonth
} from '@/lib/format';
import { useLocaleCopy } from '@/lib/locale-context';
import type { TransactionReadRow } from '@/server/read/transactions-read.server';

const ALL_VALUE = '__all';
const PAGE_SIZES = [10, 20, 50] as const;

export const Route = createFileRoute('/dashboard/transactions')({
  // URL-state filters (month is the primary spec'd path; the service
  // treats dateFrom/dateTo as exact instants, so this page encodes
  // no custom range — month boundaries stay tz-correct server-side).
  validateSearch: (search: Record<string, unknown>) => {
    const month = parseMonthSearch(search.month);
    const wallet = parseStringSearch(search.wallet);
    const category = parseStringSearch(search.category);
    const type = parseTypeSearch(search.type);
    const text = parseStringSearch(search.search);
    const page = parsePositiveIntSearch(search.page, 1, 100000);
    const perPageRaw = parsePositiveIntSearch(search.perPage, 20, 100);
    const perPage = (PAGE_SIZES as readonly number[]).includes(perPageRaw) ? perPageRaw : 20;
    return {
      ...(month ? { month } : {}),
      ...(wallet ? { wallet } : {}),
      ...(category ? { category } : {}),
      ...(type ? { type } : {}),
      ...(text ? { search: text } : {}),
      ...(page > 1 ? { page } : {}),
      ...(perPage !== 20 ? { perPage } : {})
    };
  },
  head: () => ({
    meta: [{ title: 'SpendSense: Transactions' }]
  }),
  component: TransactionsPage
});

interface TransactionsSearch {
  month?: string;
  wallet?: string;
  category?: string;
  type?: 'income' | 'expense' | 'transfer';
  search?: string;
  page?: number;
  perPage?: number;
}

function typeLabel(type: string, copy: ReturnType<typeof useLocaleCopy>['copy']): string {
  if (type === 'income') return copy.transactions.typeIncome;
  if (type === 'expense') return copy.transactions.typeExpense;
  if (type === 'transfer') return copy.transactions.typeTransfer;
  return type;
}

function amountLabel(row: TransactionReadRow, locale: 'en' | 'id'): string {
  if (row.type === 'income') {
    return `+${formatIDR(row.amountIdr, locale)}`;
  }
  if (row.type === 'expense') {
    return row.amountIdr === 0 ? formatIDR(0, locale) : formatIDR(-row.amountIdr, locale);
  }
  return formatIDR(row.amountIdr, locale);
}

function amountClassName(type: string): string {
  if (type === 'income') {
    return 'font-medium text-emerald-600 tabular-nums dark:text-emerald-400';
  }
  if (type === 'expense') {
    return 'font-medium text-rose-600 tabular-nums dark:text-rose-400';
  }
  return 'font-medium tabular-nums';
}

function TransactionsPage() {
  const { copy, locale } = useLocaleCopy();
  const navigate = useNavigate();
  const timeZone = useBrowserTimeZone();
  const searchParams = Route.useSearch() as TransactionsSearch;
  const viewedMonth =
    searchParams.month ?? (timeZone ? currentMonthInTimeZone(timeZone) : undefined);
  const page = searchParams.page ?? 1;
  const pageSize = searchParams.perPage ?? 20;
  // Memoized: a fresh "now" per render would change query keys forever.
  const at = React.useMemo(
    () => (viewedMonth && timeZone ? instantForViewedMonth(viewedMonth, timeZone) : undefined),
    [viewedMonth, timeZone]
  );

  const updateSearch = (next: Partial<TransactionsSearch>) => {
    const merged: TransactionsSearch = { ...searchParams, ...next };
    const clean: TransactionsSearch = {
      ...(merged.month ? { month: merged.month } : {}),
      ...(merged.wallet ? { wallet: merged.wallet } : {}),
      ...(merged.category ? { category: merged.category } : {}),
      ...(merged.type ? { type: merged.type } : {}),
      ...(merged.search ? { search: merged.search } : {}),
      ...(merged.page && merged.page > 1 ? { page: merged.page } : {}),
      ...(merged.perPage && merged.perPage !== 20 ? { perPage: merged.perPage } : {})
    };
    void navigate({ to: '/dashboard/transactions', search: clean });
  };

  const transactionsQuery = useQuery({
    ...transactionsQueryOptions({
      timeZone: timeZone ?? 'UTC',
      ...(viewedMonth ? { month: viewedMonth } : {}),
      ...(searchParams.wallet ? { walletId: searchParams.wallet } : {}),
      ...(searchParams.category ? { categoryId: searchParams.category } : {}),
      ...(searchParams.type ? { type: searchParams.type } : {}),
      ...(searchParams.search ? { search: searchParams.search } : {}),
      page,
      pageSize
    }),
    enabled: Boolean(timeZone && viewedMonth)
  });

  // Wallet filter options come from the overview read (the only
  // wallet list the read services expose). Category options are
  // derived WITHOUT new backend scope: this month's expense
  // breakdown from analytics (names+ids) merged with categories
  // actually present on the current transactions page. Categories
  // with no spending in the viewed month — and income-only ones
  // outside the page — may be missing from the select; the active
  // filter value is always kept selectable below regardless.
  const overviewQuery = useQuery({
    ...overviewQueryOptions({ timeZone: timeZone ?? 'UTC', ...(at ? { at } : {}) }),
    enabled: Boolean(timeZone && at)
  });
  const analyticsQuery = useQuery({
    ...analyticsQueryOptions({ timeZone: timeZone ?? 'UTC', ...(at ? { at } : {}) }),
    enabled: Boolean(timeZone && at)
  });

  const categoryOptions = React.useMemo(() => {
    const byId = new Map<string, { id: string; name: string }>();
    for (const row of analyticsQuery.data?.categoryBreakdown ?? []) {
      if (row.categoryId) {
        byId.set(row.categoryId, { id: row.categoryId, name: row.name });
      }
    }
    for (const row of transactionsQuery.data?.rows ?? []) {
      if (row.categoryName) {
        // Rows carry only the name (no id) beyond the filter value
        // itself; dedupe by name so page-present categories surface.
        const existing = [...byId.values()].find((option) => option.name === row.categoryName);
        if (!existing && searchParams.category && row.categoryName) {
          byId.set(`name:${row.categoryName}`, {
            id: searchParams.category,
            name: row.categoryName
          });
        }
      }
    }
    if (searchParams.category && !byId.has(searchParams.category)) {
      const active = [...byId.values()].find((option) => option.id === searchParams.category);
      if (!active) {
        byId.set(searchParams.category, { id: searchParams.category, name: searchParams.category });
      }
    }
    return [...byId.values()];
  }, [analyticsQuery.data, transactionsQuery.data, searchParams.category]);

  // Local text state seeds from the URL once; typing debounces back
  // into the URL, so the two never need an effect to resync.
  const [searchText, setSearchText] = React.useState(searchParams.search ?? '');
  const searchTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleSearchChange = (value: string) => {
    setSearchText(value);
    if (searchTimer.current) {
      clearTimeout(searchTimer.current);
    }
    searchTimer.current = setTimeout(() => {
      updateSearch({ search: value.trim() || undefined, page: 1 });
    }, 300);
  };

  const data = transactionsQuery.data;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / pageSize)) : 1;

  // Group rows by tz-local day with a separator heading (mirrors the
  // mobile day-grouped list); rows arrive date-DESC from the service.
  const groupedRows: Array<{
    dayKey: string;
    first: TransactionReadRow;
    rows: TransactionReadRow[];
  }> = [];
  if (data && timeZone) {
    for (const row of data.rows) {
      const dayKey = dayKeyInTimeZone(row.transactionDateISO, timeZone);
      const lastGroup = groupedRows[groupedRows.length - 1];
      if (lastGroup && lastGroup.dayKey === dayKey) {
        lastGroup.rows.push(row);
      } else {
        groupedRows.push({ dayKey, first: row, rows: [row] });
      }
    }
  }

  // `items` on the Select root lets the trigger show the label for
  // the preset value before the popup has ever opened (Base UI only
  // learns labels from mounted items otherwise).
  const walletOptions = [
    { value: ALL_VALUE, label: copy.transactions.allWallets },
    ...(overviewQuery.data?.wallets ?? []).map((wallet) => ({
      value: wallet.id,
      label: wallet.name
    }))
  ];
  const categorySelectOptions = [
    { value: ALL_VALUE, label: copy.transactions.allCategories },
    ...categoryOptions.map((option) => ({ value: option.id, label: option.name }))
  ];
  const typeOptions = [
    { value: ALL_VALUE, label: copy.transactions.allTypes },
    { value: 'income', label: copy.transactions.typeIncome },
    { value: 'expense', label: copy.transactions.typeExpense },
    { value: 'transfer', label: copy.transactions.typeTransfer }
  ];
  const pageSizeOptions = PAGE_SIZES.map((size) => ({
    value: `${size}`,
    label: `${size}`
  }));

  const isPending = transactionsQuery.isPending || !timeZone;

  return (
    <PageContainer
      pageTitle={copy.transactions.title}
      pageDescription={copy.transactions.subtitle}
      pageHeaderAction={
        viewedMonth ? (
          <MonthNavigator
            month={viewedMonth}
            timeZone={timeZone}
            locale={locale}
            onMonthChange={(month) => updateSearch({ month, page: 1 })}
          />
        ) : undefined
      }
      isLoading={isPending}
    >
      <div className='flex flex-col gap-4'>
        <div className='flex flex-wrap items-center gap-2'>
          <Input
            value={searchText}
            onChange={(event) => handleSearchChange(event.target.value)}
            placeholder={copy.transactions.searchPlaceholder}
            aria-label={copy.transactions.searchPlaceholder}
            className='w-full sm:w-64'
          />
          <Select
            items={walletOptions}
            value={searchParams.wallet ?? ALL_VALUE}
            onValueChange={(value) =>
              updateSearch({
                wallet: value && value !== ALL_VALUE ? value : undefined,
                page: 1
              })
            }
          >
            <SelectTrigger aria-label={copy.transactions.wallet}>
              <SelectValue placeholder={copy.transactions.allWallets} />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {walletOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <Select
            items={categorySelectOptions}
            value={searchParams.category ?? ALL_VALUE}
            onValueChange={(value) =>
              updateSearch({
                category: value && value !== ALL_VALUE ? value : undefined,
                page: 1
              })
            }
          >
            <SelectTrigger aria-label={copy.transactions.category}>
              <SelectValue placeholder={copy.transactions.allCategories} />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {categorySelectOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <Select
            items={typeOptions}
            value={searchParams.type ?? ALL_VALUE}
            onValueChange={(value) =>
              updateSearch({
                type:
                  value === 'income' || value === 'expense' || value === 'transfer'
                    ? value
                    : undefined,
                page: 1
              })
            }
          >
            <SelectTrigger aria-label={copy.transactions.type}>
              <SelectValue placeholder={copy.transactions.allTypes} />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {typeOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>

        {transactionsQuery.isError ? (
          <div className='flex flex-col items-start gap-3'>
            <p role='alert' className='text-sm text-destructive'>
              {copy.common.loadFailed}
            </p>
            <Button
              type='button'
              variant='outline'
              onClick={() => void transactionsQuery.refetch()}
            >
              {copy.common.retry}
            </Button>
          </div>
        ) : data ? (
          <>
            <div className='rounded-lg border'>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{copy.transactions.date}</TableHead>
                    <TableHead>{copy.transactions.wallet}</TableHead>
                    <TableHead>{copy.transactions.category}</TableHead>
                    <TableHead>{copy.transactions.type}</TableHead>
                    <TableHead>{copy.transactions.notes}</TableHead>
                    <TableHead className='text-right'>{copy.transactions.amount}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.rows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className='h-24 text-center'>
                        {copy.transactions.noResults}
                      </TableCell>
                    </TableRow>
                  ) : (
                    groupedRows.flatMap((group) => [
                      <TableRow
                        key={`day-${group.dayKey}`}
                        className='bg-muted/50 hover:bg-muted/50'
                      >
                        <TableCell colSpan={6} className='font-medium'>
                          {timeZone
                            ? formatDayLabel(group.first.transactionDateISO, timeZone, locale)
                            : group.dayKey}
                        </TableCell>
                      </TableRow>,
                      ...group.rows.map((row) => (
                        <TableRow key={row.id}>
                          <TableCell className='tabular-nums'>
                            {timeZone
                              ? formatTransactionDate(row.transactionDateISO, timeZone, locale)
                              : row.transactionDateISO}
                          </TableCell>
                          <TableCell>
                            {row.type === 'transfer' && row.targetWalletName ? (
                              <span className='inline-flex items-center gap-1.5'>
                                {row.walletName}
                                <ArrowsLeftRightIcon className='size-3.5 text-muted-foreground' />
                                {row.targetWalletName}
                              </span>
                            ) : (
                              row.walletName
                            )}
                          </TableCell>
                          <TableCell>
                            {row.categoryName ? (
                              <Badge variant='outline'>
                                {row.categoryColor ? (
                                  <span
                                    aria-hidden='true'
                                    className='size-2 rounded-full'
                                    style={{ backgroundColor: row.categoryColor }}
                                  />
                                ) : null}
                                {row.categoryName}
                              </Badge>
                            ) : (
                              <span className='text-muted-foreground'>
                                {copy.transactions.uncategorized}
                              </span>
                            )}
                          </TableCell>
                          <TableCell>{typeLabel(row.type, copy)}</TableCell>
                          <TableCell className='max-w-56 truncate'>{row.notes ?? ''}</TableCell>
                          <TableCell className={`text-right ${amountClassName(row.type)}`}>
                            {amountLabel(row, locale)}
                          </TableCell>
                        </TableRow>
                      ))
                    ])
                  )}
                </TableBody>
              </Table>
            </div>

            <div className='flex flex-wrap items-center justify-between gap-2'>
              <p role='status' className='text-sm text-muted-foreground tabular-nums'>
                {fillTemplate(copy.transactions.totalCount, { count: data.total })}
              </p>
              <div className='flex items-center gap-2'>
                <Select
                  items={pageSizeOptions}
                  value={`${pageSize}`}
                  onValueChange={(value) => {
                    if (value) {
                      updateSearch({ perPage: Number(value), page: 1 });
                    }
                  }}
                >
                  <SelectTrigger aria-label={copy.transactions.perPage} className='h-8'>
                    <SelectValue placeholder={pageSize} />
                  </SelectTrigger>
                  <SelectContent side='top'>
                    <SelectGroup>
                      {PAGE_SIZES.map((size) => (
                        <SelectItem key={size} value={`${size}`}>
                          {size}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  disabled={page <= 1}
                  onClick={() => updateSearch({ page: page - 1 })}
                >
                  {copy.transactions.previousPage}
                </Button>
                <span role='status' className='text-sm font-medium tabular-nums'>
                  {fillTemplate(copy.transactions.pageOf, { page, pages: totalPages })}
                </span>
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  disabled={page >= totalPages}
                  onClick={() => updateSearch({ page: page + 1 })}
                >
                  {copy.transactions.nextPage}
                </Button>
              </div>
            </div>
          </>
        ) : null}
      </div>
    </PageContainer>
  );
}
