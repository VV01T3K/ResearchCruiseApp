import { ParsedLocation, redirect } from '@tanstack/react-router';
import type { QueryClient } from '@tanstack/react-query';

import { Role } from '@/integrations/auth/types';
import { currentUserQueryOptions } from '@/integrations/tanstack/query/auth';

type GuardContextType = {
  context: {
    queryClient: QueryClient;
  };
  location: ParsedLocation<object>;
  cause: 'preload' | 'enter' | 'stay';
};

type GlobalGuardType = {
  withRoles: (...roles: Role[]) => (context: GuardContextType) => Promise<void>;
  authenticated: () => (context: GuardContextType) => Promise<void>;
  unauthenticated: () => (context: GuardContextType) => Promise<void>;
};

export function safeRedirect(href: string | undefined): string | undefined {
  if (!href) return undefined;
  const url = new URL(href, window.location.origin);
  return url.origin === window.location.origin ? url.pathname + url.search + url.hash : undefined;
}

// A new filter or tab in the address stays on the page, so it must not wait for the server.
function getUser(queryClient: QueryClient, cause: GuardContextType['cause']) {
  const options = currentUserQueryOptions();
  return queryClient.query(cause === 'stay' ? { ...options, staleTime: 'static' } : options);
}

export const allowOnly: GlobalGuardType = {
  withRoles: (...roles: Role[]): ((context: GuardContextType) => Promise<void>) => {
    return async ({ context, location, cause }) => {
      const currentUser = await getUser(context.queryClient, cause);

      if (!currentUser) {
        throw redirect({
          to: '/login',
          search: location.href === '/' ? {} : { redirect: location.href },
        });
      }

      if (!roles.some((r) => currentUser.roles.includes(r))) {
        throw redirect({
          to: '/',
        });
      }
    };
  },
  authenticated: (): ((context: GuardContextType) => Promise<void>) => {
    return async ({ context, location, cause }) => {
      const currentUser = await getUser(context.queryClient, cause);

      if (!currentUser) {
        throw redirect({
          to: '/login',
          search: location.href === '/' ? {} : { redirect: location.href },
        });
      }
    };
  },
  unauthenticated: (): ((context: GuardContextType) => Promise<void>) => {
    return async ({ context }) => {
      const currentUser = await context.queryClient.query(currentUserQueryOptions());

      if (currentUser) {
        throw redirect({
          to: '/',
        });
      }
    };
  },
};
