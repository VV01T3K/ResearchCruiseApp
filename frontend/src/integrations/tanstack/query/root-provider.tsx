import {
  hashKey,
  MutationCache,
  type Query,
  QueryCache,
  QueryClient,
  QueryClientProvider,
  type QueryKey,
} from '@tanstack/react-query';
import { getErrorMessage } from '@/api/errors';
import { toast } from '@/components/shared/layout/toast';
import { captureMutationFailure, captureQueryFailure, isRetryableFailure } from '@/integrations/sentry/mutations';

// A group waits for its slowest query; results that finished earlier must still count as fresh at mount.
export const groupedQueryStaleTime = 10_000;

const currentUserQueryHash = hashKey(['users', 'me']);

export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: isRetryableFailure } },
  queryCache: new QueryCache({
    // Failed first loads are shown by the page that needs the data; a failed background refresh
    // leaves stale data on screen, so it gets a notification.
    onError: (error, query) => {
      captureQueryFailure(error, query.queryKey);
      if (query.state.data !== undefined)
        toast.backgroundError(getErrorMessage(error, 'Nie udało się odświeżyć danych'));
    },
  }),
  mutationCache: new MutationCache({
    // Returned so that a mutation stays pending until the queries a page suspends on have refetched;
    // optional queries (plain useQuery) refresh in the background.
    onSuccess: (_data, _variables, _context, mutation) => {
      mutation.meta?.onAccepted?.();
      const invalidates = mutation.meta?.invalidates;
      if (invalidates === false) return;
      const isRequired = (query: Query) => query.observers.some((observer) => observer.options.suspense);
      const shouldAwait = mutation.meta?.awaitRefetch !== false;

      if (Array.isArray(invalidates)) {
        const includesCurrentUser = invalidates.some((key) => hashKey(key) === currentUserQueryHash);
        const isAllowed = (query: Query) => includesCurrentUser || query.queryHash !== currentUserQueryHash;
        if (!shouldAwait) {
          for (const queryKey of invalidates) {
            void queryClient.invalidateQueries({ queryKey, predicate: isAllowed });
          }
          return;
        }
        for (const queryKey of invalidates) {
          void queryClient.invalidateQueries({
            queryKey,
            predicate: (query) => isAllowed(query) && !isRequired(query),
          });
        }
        return Promise.all(
          invalidates.map((queryKey) =>
            queryClient.invalidateQueries({
              queryKey,
              predicate: (query) => isAllowed(query) && isRequired(query),
            })
          )
        );
      }

      const isAllowed = (query: Query) => query.queryHash !== currentUserQueryHash;
      if (!shouldAwait) {
        void queryClient.invalidateQueries({ predicate: isAllowed });
        return;
      }
      void queryClient.invalidateQueries({ predicate: (query) => isAllowed(query) && !isRequired(query) });
      return queryClient.invalidateQueries({ predicate: (query) => isAllowed(query) && isRequired(query) });
    },
    onError: (error, _variables, _context, mutation) => {
      if (!mutation.meta?.skipsErrorReport) captureMutationFailure(error, mutation.options.mutationKey);
      if (!mutation.options.onError && !mutation.meta?.handlesError) {
        toast.error(getErrorMessage(error, 'Operacja nie powiodła się'));
      }
    },
  }),
});

declare module '@tanstack/react-query' {
  interface Register {
    mutationMeta: {
      handlesError?: boolean;
      skipsErrorReport?: boolean;
      invalidates?: boolean | readonly QueryKey[];
      awaitRefetch?: boolean;
      /** Runs when the server has accepted the mutation, before the refetch. */
      onAccepted?: () => void;
    };
  }
}

export function TanStackQueryProvider({ children }: { children: React.ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
