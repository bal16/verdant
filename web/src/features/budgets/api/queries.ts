import { queryOptions } from '@tanstack/react-query';

import { listBudgetsProgressFn } from './budgets.functions';

export const budgetsKeys = {
  all: ['budgets-progress'] as const,
  detail: (timeZone: string, nowISO: string) => [...budgetsKeys.all, timeZone, nowISO] as const
};

export const budgetsProgressQueryOptions = (params: { timeZone: string; nowISO: string }) =>
  queryOptions({
    queryKey: budgetsKeys.detail(params.timeZone, params.nowISO),
    queryFn: () =>
      listBudgetsProgressFn({
        data: { timeZone: params.timeZone, nowISO: params.nowISO }
      })
  });
