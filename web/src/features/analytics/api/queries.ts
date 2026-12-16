import { queryOptions } from '@tanstack/react-query';

import { getAnalyticsFn } from './analytics.functions';

export const analyticsKeys = {
  all: ['analytics'] as const,
  detail: (timeZone: string, at?: string) => [...analyticsKeys.all, timeZone, at ?? 'now'] as const
};

export const analyticsQueryOptions = (params: { timeZone: string; at?: string }) =>
  queryOptions({
    queryKey: analyticsKeys.detail(params.timeZone, params.at),
    queryFn: () =>
      getAnalyticsFn({
        data: { timeZone: params.timeZone, ...(params.at ? { at: params.at } : {}) }
      })
  });
