import {
  hashKey,
  MutationCache,
  type Query,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { getErrorMessage } from '@/api/errors';
import { toast } from '@/components/shared/layout/toast';
import { captureMutationFailure, captureQueryFailure, isRetryableFailure } from '@/integrations/sentry/mutations';

// A group waits for its slowest query; results that finished earlier must still count as fresh at mount.
export const groupedQueryStaleTime = 10_000;

const currentUserQueryHash = hashKey(['users', 'me']);

/**
 * Marks all cached data as out of date: what is on screen reloads now, the rest when it is next opened.
 * Waits only for the queries a page suspends on. The signed-in user reloads only when their own account changed.
 */
export function refreshQueries(client: QueryClient, changesOwnAccount = false) {
  const isRequired = (query: Query) => query.observers.some((observer) => observer.options.suspense);
  const isIncluded = (query: Query) => changesOwnAccount || query.queryHash !== currentUserQueryHash;
  // A first load or preload already running may return data from before the save, and would count as fresh.
  for (const query of client.getQueryCache().findAll({ fetchStatus: 'fetching', predicate: isIncluded })) {
    if (query.state.data !== undefined && query.isActive()) continue;
    query.promise?.then(
      () => client.invalidateQueries({ queryKey: query.queryKey, exact: true }),
      () => {}
    );
  }
  void client.invalidateQueries({ predicate: (query) => isIncluded(query) && !isRequired(query) });
  return client.invalidateQueries({ predicate: (query) => isIncluded(query) && isRequired(query) });
}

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
    // Returned so that a mutation stays pending until the page shows the new data.
    onSuccess: (_data, _variables, _context, mutation) => {
      mutation.meta?.onAccepted?.();
      if (mutation.meta?.invalidates === false) return;
      const refreshed = refreshQueries(queryClient, mutation.meta?.changesOwnAccount);
      return mutation.meta?.awaitRefetch === false ? undefined : refreshed;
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
      /** False when the caller refreshes once after several mutations, or nothing changed. */
      invalidates?: boolean;
      changesOwnAccount?: boolean;
      awaitRefetch?: boolean;
      /** Runs when the server has accepted the mutation, before the refetch. */
      onAccepted?: () => void;
    };
  }
}

export function TanStackQueryProvider({ children }: { children: React.ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
