import { queryOptions } from '@tanstack/react-query';

import { getOverviewFn } from './overview.functions';

export const overviewKeys = {
  all: ['overview'] as const,
  detail: (timeZone: string, at?: string) => [...overviewKeys.all, timeZone, at ?? 'now'] as const
};

export const overviewQueryOptions = (params: { timeZone: string; at?: string }) =>
  queryOptions({
    queryKey: overviewKeys.detail(params.timeZone, params.at),
    queryFn: () =>
      getOverviewFn({
        data: { timeZone: params.timeZone, ...(params.at ? { at: params.at } : {}) }
      })
  });
