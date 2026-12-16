import { queryOptions } from '@tanstack/react-query';

import { getCurrentUserFn } from './session.functions';

export const authKeys = {
  user: ['auth', 'user'] as const
};

/**
 * The current user, cached for the whole session so the root beforeLoad
 * doesn't call the server on every navigation. Sign-out removes this
 * entry directly (see the header sign-out button).
 */
export const currentUserQueryOptions = () =>
  queryOptions({
    queryKey: authKeys.user,
    queryFn: () => getCurrentUserFn(),
    staleTime: Infinity
  });
