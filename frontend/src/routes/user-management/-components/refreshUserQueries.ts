import type { QueryClient } from '@tanstack/react-query';
import { getGetApplicationsQueryKey } from '@/api/generated/endpoints/applications.gen';
import { getGetCruisesQueryKey } from '@/api/generated/endpoints/cruises.gen';
import {
  getGetAvailableCruiseManagersQueryKey,
  getGetCurrentUserQueryKey,
  getGetUsersQueryKey,
} from '@/api/generated/endpoints/users.gen';

const queryKeysShowingUsers = [
  getGetAvailableCruiseManagersQueryKey(),
  getGetApplicationsQueryKey(),
  getGetCruisesQueryKey(),
];

export const userQueryKeys = [getGetUsersQueryKey(), ...queryKeysShowingUsers];

/** Waits only for the user list, which is on screen. */
export function refreshUserQueries(queryClient: QueryClient, includesOwnAccount: boolean) {
  for (const queryKey of queryKeysShowingUsers) void queryClient.invalidateQueries({ queryKey });
  if (includesOwnAccount) void queryClient.invalidateQueries({ queryKey: getGetCurrentUserQueryKey(), exact: true });
  return queryClient.invalidateQueries({ queryKey: getGetUsersQueryKey(), exact: true });
}
