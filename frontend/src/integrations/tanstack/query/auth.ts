import { hashKey, queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import { useCallback, useSyncExternalStore } from 'react';

import {
  getAuthGeneration,
  getValidAccessToken,
  refreshSession,
  prepareForLogout,
  completeLogout,
  getSession,
  SessionRefreshError,
  setSession,
  subscribeAuthDetails,
} from '@/integrations/auth/session';
import { ApiError, getProblemDetail } from '@/api/errors';
import type { UserResponse } from '@/api/generated/schemas';
import type { Role, SignInResult } from '@/integrations/auth/types';
import { logout as logoutSession, useLogin } from '@/api/generated/endpoints/auth.gen';
import { getCurrentUser, getGetCurrentUserQueryKey } from '@/api/generated/endpoints/users.gen';

let consumedSessionUser: UserResponse | null | undefined;

async function fetchCurrentUser(): Promise<UserResponse | null> {
  try {
    if (!(await getValidAccessToken())) return null;
    const sessionUser = getSession()?.user;
    if (sessionUser && sessionUser !== consumedSessionUser) {
      consumedSessionUser = sessionUser;
      return sessionUser;
    }
    return await getCurrentUser();
  } catch (error) {
    if (
      (error instanceof ApiError && error.status === 401) ||
      (error instanceof SessionRefreshError && error.unauthorized)
    )
      return null;
    throw error;
  }
}

export function currentUserQueryOptions() {
  return queryOptions<UserResponse | null>({
    queryKey: getGetCurrentUserQueryKey(),
    queryFn: fetchCurrentUser,
    refetchOnWindowFocus: true,
    staleTime: 60_000,
  });
}

export function clearAccountQueries(queryClient: QueryClient, user: UserResponse | null = null) {
  const currentUserQueryKey = currentUserQueryOptions().queryKey;
  void queryClient.cancelQueries({ queryKey: currentUserQueryKey, exact: true });
  queryClient.removeQueries({ predicate: (query) => query.queryHash !== hashKey(currentUserQueryKey) });
  queryClient.setQueryData(currentUserQueryKey, user);
}

function clearSession(queryClient: QueryClient) {
  consumedSessionUser = undefined;
  setSession(undefined);
  clearAccountQueries(queryClient);
}

function clearSessionEverywhere(queryClient: QueryClient, expired = false) {
  consumedSessionUser = undefined;
  completeLogout(expired);
  clearAccountQueries(queryClient);
}

export function useCurrentUser() {
  return useQuery(currentUserQueryOptions()).data ?? null;
}

export function useAuthDetails() {
  return useSyncExternalStore(subscribeAuthDetails, getSession, getSession);
}

export function isInRole(user: UserResponse | null, allowedRoles: Role | Role[]) {
  const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
  return !!user && roles.some((role) => user.roles.includes(role));
}

export function useSignIn() {
  const queryClient = useQueryClient();
  const { mutateAsync: login } = useLogin({ mutation: { meta: { handlesError: true, invalidates: false } } });

  return async (email: string, password: string): Promise<SignInResult> => {
    const generation = getAuthGeneration();
    let response;
    try {
      response = await login({ data: { email, password } });
    } catch (error) {
      clearSession(queryClient);
      return { error: getProblemDetail(error, 'Wystąpił błąd podczas logowania. Spróbuj ponownie.') };
    }

    if (!getSession() && getAuthGeneration() !== generation) {
      await logoutSession().catch(() => undefined);
      return { error: 'Wylogowano w innej karcie. Zaloguj się ponownie.' };
    }

    setSession(response);
    try {
      // Fetched outside the query cache: sign-in reports this failure itself.
      const user = response.user ?? (await fetchCurrentUser());
      if (response.user) consumedSessionUser = response.user;
      if (!user || !getSession()) throw new Error('Nie udało się wczytać profilu konta.');
      clearAccountQueries(queryClient, user);
      return 'success';
    } catch (error) {
      await prepareForLogout();
      await logoutSession().catch(() => undefined);
      clearSessionEverywhere(queryClient, true);
      return { error: getProblemDetail(error, 'Nie udało się wczytać profilu. Spróbuj ponownie.') };
    }
  };
}

export function useSessionActions() {
  const queryClient = useQueryClient();
  const refresh = useCallback(async () => {
    await refreshSession();
  }, []);
  const signOut = useCallback(
    async ({ expired = false } = {}) => {
      await prepareForLogout();
      await logoutSession().catch(() => undefined);
      clearSessionEverywhere(queryClient, expired);
    },
    [queryClient]
  );

  return {
    refresh,
    signOut,
  };
}
