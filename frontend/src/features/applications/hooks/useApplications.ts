import { infiniteQueryOptions, keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { getApplications, getGetApplicationsQueryKey } from '@/api/generated/endpoints/applications.gen';
import type { GetApplicationsParams } from '@/api/generated/schemas';

type CruiseApplicationsFilter = Pick<GetApplicationsParams, 'number' | 'date' | 'status' | 'year' | 'cruiseManager'>;
type CruiseApplicationsSort = Required<Pick<GetApplicationsParams, 'sortBy' | 'descending'>>;

const DEFAULT_SORT: CruiseApplicationsSort = { sortBy: 'number', descending: true };
const CRUISE_APPLICATIONS_PAGE_SIZE = 20;

export const applicationsInfiniteQueryKeyPrefix = [...getGetApplicationsQueryKey(), 'infinite'] as const;

export function cruiseApplicationsInfiniteQueryOptions(
  filter: CruiseApplicationsFilter = {},
  sort: CruiseApplicationsSort = DEFAULT_SORT
) {
  return infiniteQueryOptions({
    // Share the generated invalidation prefix, with a distinct infinite-query cache entry.
    queryKey: [...applicationsInfiniteQueryKeyPrefix, filter, sort],
    queryFn: ({ pageParam, signal }) =>
      getApplications(
        {
          ...filter,
          ...sort,
          pageSize: CRUISE_APPLICATIONS_PAGE_SIZE,
          cursor: pageParam ?? undefined,
        },
        { signal }
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    throwOnError: true,
  });
}

export function useCruiseApplicationsInfiniteQuery(
  filter: CruiseApplicationsFilter = {},
  sort: CruiseApplicationsSort = DEFAULT_SORT
) {
  return useInfiniteQuery(cruiseApplicationsInfiniteQueryOptions(filter, sort));
}
