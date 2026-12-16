import { queryOptions } from '@tanstack/react-query';

import { listInvitesFn } from './invites.functions';

export const adminInvitesKeys = {
  list: ['admin', 'invites'] as const
};

export const listInvitesQueryOptions = () =>
  queryOptions({
    queryKey: adminInvitesKeys.list,
    queryFn: () => listInvitesFn()
  });
