import { queryOptions } from '@tanstack/react-query';

import { listMySessionsFn } from './account.functions';
import { listMyTokensFn } from './tokens.functions';

export const settingsKeys = {
  sessions: ['settings', 'sessions'] as const,
  tokens: ['settings', 'tokens'] as const
};

export const mySessionsQueryOptions = () =>
  queryOptions({
    queryKey: settingsKeys.sessions,
    queryFn: () => listMySessionsFn()
  });

export const myTokensQueryOptions = () =>
  queryOptions({
    queryKey: settingsKeys.tokens,
    queryFn: () => listMyTokensFn()
  });
