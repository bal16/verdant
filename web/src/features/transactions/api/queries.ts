import { queryOptions } from '@tanstack/react-query';

import { listCategoriesFn } from './categories.functions';
import { listTransactionsFn } from './transactions.functions';

export interface TransactionsQueryParams {
  timeZone: string;
  month?: string;
  dateFromISO?: string;
  dateToISO?: string;
  walletId?: string;
  categoryId?: string;
  type?: 'income' | 'expense' | 'transfer';
  search?: string;
  page: number;
  pageSize: number;
}

export const transactionsKeys = {
  all: ['transactions'] as const,
  detail: (params: TransactionsQueryParams) =>
    [
      ...transactionsKeys.all,
      params.timeZone,
      params.month ?? '',
      params.dateFromISO ?? '',
      params.dateToISO ?? '',
      params.walletId ?? '',
      params.categoryId ?? '',
      params.type ?? '',
      params.search ?? '',
      params.page,
      params.pageSize
    ] as const
};

export const transactionsQueryOptions = (params: TransactionsQueryParams) =>
  queryOptions({
    queryKey: transactionsKeys.detail(params),
    queryFn: () =>
      listTransactionsFn({
        data: {
          timeZone: params.timeZone,
          ...(params.month ? { month: params.month } : {}),
          ...(params.dateFromISO ? { dateFromISO: params.dateFromISO } : {}),
          ...(params.dateToISO ? { dateToISO: params.dateToISO } : {}),
          ...(params.walletId ? { walletId: params.walletId } : {}),
          ...(params.categoryId ? { categoryId: params.categoryId } : {}),
          ...(params.type ? { type: params.type } : {}),
          ...(params.search ? { search: params.search } : {}),
          page: params.page,
          pageSize: params.pageSize
        }
      })
  });

// Full category list for the transactions filter select (user-scoped
// server-side; no client params, so the key is static).
export const categoriesQueryOptions = () =>
  queryOptions({
    queryKey: [...transactionsKeys.all, 'categories'] as const,
    queryFn: () => listCategoriesFn()
  });
