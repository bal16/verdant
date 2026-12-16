import { queryOptions } from '@tanstack/react-query';

import { listMySessionsFn } from './account.functions';

export const settingsKeys = {
  sessions: ['settings', 'sessions'] as const
};

export const mySessionsQueryOptions = () =>
  queryOptions({
    queryKey: settingsKeys.sessions,
    queryFn: () => listMySessionsFn()
  });
