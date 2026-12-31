import {
  queryOptions as queryOptionsBuilder,
  useMutation,
  useSuspenseQuery
} from '@tanstack/react-query';
import type {
  DataTag,
  MutationFunction,
  QueryClient,
  QueryFunction,
  QueryKey,
  UseMutationOptions,
  UseMutationResult,
  UseSuspenseQueryOptions,
  UseSuspenseQueryResult
} from '@tanstack/react-query';

import type {
  ApplicationCruiseResponse,
  ApplicationDecisionRequest,
  ApplicationFilterCountsResponse,
  ApplicationPersonResponse,
  ApplicationResponse,
  ApplicationsPageResponse,
  CruiseApplicationCandidateResponse,
  CruiseApplicationEvaluation,
  FileContent,
  FormAFields,
  FormAOptions,
  FormAWriteRequest,
  FormBFields,
  FormBOptions,
  FormBWriteRequest,
  FormCFields,
  FormCWriteRequest,
  GetApplicationFilterCountsParams,
  GetApplicationFormAContextParams,
  GetApplicationSupervisorReviewParams,
  GetApplicationsForCruisePlanningParams,
  GetApplicationsParams,
  HttpValidationProblemDetails,
  ProblemDetails,
  RevisionResponse,
  SupervisorDecisionRequest,
  SupervisorEmailUpdateRequest,
  SupervisorReviewResponse
} from '../schemas';

import { customFetch } from '../../fetch.ts';
import type { ErrorType } from '../../fetch.ts';



type SecondParameter<T extends (...args: never) => unknown> = Parameters<T>[1];


const getHeaders = (...sources: (RequestInit['headers'] | Record<string, string | number | boolean | bigint | readonly string[] | undefined>)[]) => {
  const seen = new Set<string>();
  const layers: [string, string | readonly string[]][][] = [];
  for (const source of sources.reverse()) {
    if (!source) continue;
    const entries = source instanceof Headers
      ? source.entries()
      : Symbol.iterator in source
        ? Array.from(source as Iterable<Iterable<string>>, (entry) => Array.from(entry) as [string, string])
        : Object.entries<string | number | boolean | bigint | readonly string[] | undefined>(source);
    const layer: [string, string | readonly string[]][] = [];
    for (const [name, value] of entries) {
      if (value !== undefined && !seen.has(name.toLowerCase())) layer.push([name, typeof value === 'object' ? value : String(value)]);
    }
    for (const [name] of layer) seen.add(name.toLowerCase());
    layers.push(layer);
  }
  return Object.fromEntries(layers.reverse().flat()) as Extract<RequestInit['headers'], Record<string, unknown>>;
};


const withQueryKey = <T extends object, K>(query: T, queryKey: K): T & { queryKey: K } => {
  const result = { queryKey } as T & { queryKey: K };
  for (const key of Object.keys(query)) {
    // The explicit queryKey always wins, matching the previous
    // `{ ...query, queryKey }` spread where it was set last.
    if (key === 'queryKey') continue;
    Object.defineProperty(result, key, {
      enumerable: true,
      configurable: true,
      get: () => (query as Record<string, unknown>)[key],
    });
  }
  return result;
};

export const getGetApplicationsUrl = (params?: GetApplicationsParams,) => {
  const normalizedParams = new URLSearchParams();

  Object.entries(params || {}).forEach(([key, value]) => {
    const explodeParameters = ["number","date","status","year","cruiseManager"];

    if (Array.isArray(value) && explodeParameters.includes(key)) {
      value.forEach((v) => {
        normalizedParams.append(key, v === null ? 'null' : String(v));
      });
      return;
    }

    if (value !== undefined) {
      normalizedParams.append(key, value === null ? 'null' : String(value))
    }
  });

  const stringifiedParams = normalizedParams.toString();

  return stringifiedParams.length > 0 ? `/applications?${stringifiedParams}` : `/applications`
}

/**
 * @summary Get visible applications.
 */
export const getApplications = async (params?: GetApplicationsParams, options?: Parameters<typeof customFetch>[1]): Promise<ApplicationsPageResponse> => {

  return customFetch<ApplicationsPageResponse>(getGetApplicationsUrl(params),
  {
    ...options,
    method: 'GET'


  }
);}





export const getGetApplicationsQueryKey = (params?: GetApplicationsParams,) => {
    const queryKey = [
    'applications', ...(params ? [params] : [])
    ] as const;
    return queryKey as DataTag<typeof queryKey, Awaited<ReturnType<typeof getApplications>>, ErrorType<ProblemDetails>>;
    }


export const getGetApplicationsSuspenseQueryOptions = <TData = Awaited<ReturnType<typeof getApplications>>, TError = ErrorType<ProblemDetails>>(params?: GetApplicationsParams, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplications>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
) => {

const {query: queryOptions, request: requestOptions} = options ?? {};

  const queryKey =  queryOptions?.queryKey ?? getGetApplicationsQueryKey(params);



    const queryFn: QueryFunction<Awaited<ReturnType<typeof getApplications>>> = ({ signal }) => getApplications(params, { signal, ...requestOptions });





   return  queryOptionsBuilder({ queryKey, ...queryOptions, queryFn: queryOptions?.queryFn ?? queryFn}) as UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplications>>, TError, TData> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplications>>, TError> } & { throwOnError?: ((this: never, error: TError) => boolean) & { readonly __inferenceOnly: never } }
}

export type GetApplicationsSuspenseQueryResult = NonNullable<Awaited<ReturnType<typeof getApplications>>>
export type GetApplicationsSuspenseQueryError = ErrorType<ProblemDetails>


/** @summary Get visible applications. */
export function useGetApplicationsSuspense<TData = Awaited<ReturnType<typeof getApplications>>, TError = ErrorType<ProblemDetails>>(
 params: undefined |  GetApplicationsParams, options: { query:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplications>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplications>>, TError> }
/** @summary Get visible applications. */
export function useGetApplicationsSuspense<TData = Awaited<ReturnType<typeof getApplications>>, TError = ErrorType<ProblemDetails>>(
 params?: GetApplicationsParams, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplications>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplications>>, TError> }
/** @summary Get visible applications. */
export function useGetApplicationsSuspense<TData = Awaited<ReturnType<typeof getApplications>>, TError = ErrorType<ProblemDetails>>(
 params?: GetApplicationsParams, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplications>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplications>>, TError> }
/** @summary Get visible applications. */
export function useGetApplicationsSuspense<TData = Awaited<ReturnType<typeof getApplications>>, TError = ErrorType<ProblemDetails>>(
 params?: GetApplicationsParams, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplications>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
 ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplications>>, TError> } {

  const queryOptions = getGetApplicationsSuspenseQueryOptions(params,options)

  const query = useSuspenseQuery(queryOptions, queryClient) as  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplications>>, TError> };

  return withQueryKey(query, queryOptions.queryKey);
}






export const getCreateApplicationUrl = () => {




  return `/applications`
}

/**
 * @summary Create an application from Form A.
 */
export const createApplication = async (formAWriteRequest: FormAWriteRequest, options?: Parameters<typeof customFetch>[1]): Promise<void> => {

  return customFetch<void>(getCreateApplicationUrl(),
  {
    ...options,
    method: 'POST',
    headers: getHeaders({ 'Content-Type': 'application/json' }, options?.headers),
    body: JSON.stringify(formAWriteRequest)
  }
);}





export const getCreateApplicationMutationKey = () => ['createApplication'] as const;

export const getCreateApplicationMutationOptions = <TError = ErrorType<ProblemDetails>,
    TContext = unknown>(options?: { mutation?:UseMutationOptions<Awaited<ReturnType<typeof createApplication>>, TError,CreateApplicationMutationVariables, TContext>, request?: SecondParameter<typeof customFetch>}
): UseMutationOptions<Awaited<ReturnType<typeof createApplication>>, TError,CreateApplicationMutationVariables, TContext> => {

const mutationKey = getCreateApplicationMutationKey();
const {mutation: mutationOptions, request: requestOptions} = options ?
      options.mutation && 'mutationKey' in options.mutation && options.mutation.mutationKey ?
      options
      : {...options, mutation: {...options.mutation, mutationKey}}
      : {mutation: { mutationKey, }, request: undefined};




      const mutationFn: MutationFunction<Awaited<ReturnType<typeof createApplication>>, CreateApplicationMutationVariables> = (props) => {
          const {data} = props ?? {};

          return  createApplication(data,requestOptions)
        }






  return  { mutationFn, ...mutationOptions }}

    export type CreateApplicationMutationResult = NonNullable<Awaited<ReturnType<typeof createApplication>>>
    export type CreateApplicationMutationBody = FormAWriteRequest
    export type CreateApplicationMutationError = ErrorType<ProblemDetails>
    export type CreateApplicationMutationVariables = {data: FormAWriteRequest}

    /** @summary Create an application from Form A. */
export const useCreateApplication = <TError = ErrorType<ProblemDetails>,
    TContext = unknown>(options?: { mutation?:UseMutationOptions<Awaited<ReturnType<typeof createApplication>>, TError,CreateApplicationMutationVariables, TContext>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient): UseMutationResult<
        Awaited<ReturnType<typeof createApplication>>,
        TError,
        CreateApplicationMutationVariables,
        TContext
      > => {
      return useMutation(getCreateApplicationMutationOptions(options), queryClient);
    }
    export const getGetApplicationFilterCountsUrl = (params?: GetApplicationFilterCountsParams,) => {
  const normalizedParams = new URLSearchParams();

  Object.entries(params || {}).forEach(([key, value]) => {
    const explodeParameters = ["number","date","status","year","cruiseManager"];

    if (Array.isArray(value) && explodeParameters.includes(key)) {
      value.forEach((v) => {
        normalizedParams.append(key, v === null ? 'null' : String(v));
      });
      return;
    }


  });

  const stringifiedParams = normalizedParams.toString();

  return stringifiedParams.length > 0 ? `/applications/filter-counts?${stringifiedParams}` : `/applications/filter-counts`
}

/**
 * @summary Count visible applications for each filter option.
 */
export const getApplicationFilterCounts = async (params?: GetApplicationFilterCountsParams, options?: Parameters<typeof customFetch>[1]): Promise<ApplicationFilterCountsResponse> => {

  return customFetch<ApplicationFilterCountsResponse>(getGetApplicationFilterCountsUrl(params),
  {
    ...options,
    method: 'GET'


  }
);}





export const getGetApplicationFilterCountsQueryKey = (params?: GetApplicationFilterCountsParams,) => {
    const queryKey = [
    'applications','filter-counts', ...(params ? [params] : [])
    ] as const;
    return queryKey as DataTag<typeof queryKey, Awaited<ReturnType<typeof getApplicationFilterCounts>>, ErrorType<ProblemDetails>>;
    }


export const getGetApplicationFilterCountsSuspenseQueryOptions = <TData = Awaited<ReturnType<typeof getApplicationFilterCounts>>, TError = ErrorType<ProblemDetails>>(params?: GetApplicationFilterCountsParams, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFilterCounts>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
) => {

const {query: queryOptions, request: requestOptions} = options ?? {};

  const queryKey =  queryOptions?.queryKey ?? getGetApplicationFilterCountsQueryKey(params);



    const queryFn: QueryFunction<Awaited<ReturnType<typeof getApplicationFilterCounts>>> = ({ signal }) => getApplicationFilterCounts(params, { signal, ...requestOptions });





   return  queryOptionsBuilder({ queryKey, ...queryOptions, queryFn: queryOptions?.queryFn ?? queryFn}) as UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFilterCounts>>, TError, TData> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFilterCounts>>, TError> } & { throwOnError?: ((this: never, error: TError) => boolean) & { readonly __inferenceOnly: never } }
}

export type GetApplicationFilterCountsSuspenseQueryResult = NonNullable<Awaited<ReturnType<typeof getApplicationFilterCounts>>>
export type GetApplicationFilterCountsSuspenseQueryError = ErrorType<ProblemDetails>


/** @summary Count visible applications for each filter option. */
export function useGetApplicationFilterCountsSuspense<TData = Awaited<ReturnType<typeof getApplicationFilterCounts>>, TError = ErrorType<ProblemDetails>>(
 params: undefined |  GetApplicationFilterCountsParams, options: { query:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFilterCounts>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFilterCounts>>, TError> }
/** @summary Count visible applications for each filter option. */
export function useGetApplicationFilterCountsSuspense<TData = Awaited<ReturnType<typeof getApplicationFilterCounts>>, TError = ErrorType<ProblemDetails>>(
 params?: GetApplicationFilterCountsParams, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFilterCounts>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFilterCounts>>, TError> }
/** @summary Count visible applications for each filter option. */
export function useGetApplicationFilterCountsSuspense<TData = Awaited<ReturnType<typeof getApplicationFilterCounts>>, TError = ErrorType<ProblemDetails>>(
 params?: GetApplicationFilterCountsParams, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFilterCounts>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFilterCounts>>, TError> }
/** @summary Count visible applications for each filter option. */
export function useGetApplicationFilterCountsSuspense<TData = Awaited<ReturnType<typeof getApplicationFilterCounts>>, TError = ErrorType<ProblemDetails>>(
 params?: GetApplicationFilterCountsParams, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFilterCounts>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
 ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFilterCounts>>, TError> } {

  const queryOptions = getGetApplicationFilterCountsSuspenseQueryOptions(params,options)

  const query = useSuspenseQuery(queryOptions, queryClient) as  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFilterCounts>>, TError> };

  return withQueryKey(query, queryOptions.queryKey);
}






export const getGetApplicationManagersUrl = () => {




  return `/applications/managers`
}

/**
 * @summary Get managers of applications visible to the current user.
 */
export const getApplicationManagers = async ( options?: Parameters<typeof customFetch>[1]): Promise<ApplicationPersonResponse[]> => {

  return customFetch<ApplicationPersonResponse[]>(getGetApplicationManagersUrl(),
  {
    ...options,
    method: 'GET'


  }
);}





export const getGetApplicationManagersQueryKey = () => {
    const queryKey = [
    'applications','managers'
    ] as const;
    return queryKey as DataTag<typeof queryKey, Awaited<ReturnType<typeof getApplicationManagers>>, ErrorType<ProblemDetails>>;
    }


export const getGetApplicationManagersSuspenseQueryOptions = <TData = Awaited<ReturnType<typeof getApplicationManagers>>, TError = ErrorType<ProblemDetails>>( options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationManagers>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
) => {

const {query: queryOptions, request: requestOptions} = options ?? {};

  const queryKey =  queryOptions?.queryKey ?? getGetApplicationManagersQueryKey();



    const queryFn: QueryFunction<Awaited<ReturnType<typeof getApplicationManagers>>> = ({ signal }) => getApplicationManagers({ signal, ...requestOptions });





   return  queryOptionsBuilder({ queryKey, ...queryOptions, queryFn: queryOptions?.queryFn ?? queryFn}) as UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationManagers>>, TError, TData> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationManagers>>, TError> } & { throwOnError?: ((this: never, error: TError) => boolean) & { readonly __inferenceOnly: never } }
}

export type GetApplicationManagersSuspenseQueryResult = NonNullable<Awaited<ReturnType<typeof getApplicationManagers>>>
export type GetApplicationManagersSuspenseQueryError = ErrorType<ProblemDetails>


/** @summary Get managers of applications visible to the current user. */
export function useGetApplicationManagersSuspense<TData = Awaited<ReturnType<typeof getApplicationManagers>>, TError = ErrorType<ProblemDetails>>(
  options: { query:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationManagers>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationManagers>>, TError> }
/** @summary Get managers of applications visible to the current user. */
export function useGetApplicationManagersSuspense<TData = Awaited<ReturnType<typeof getApplicationManagers>>, TError = ErrorType<ProblemDetails>>(
  options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationManagers>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationManagers>>, TError> }
/** @summary Get managers of applications visible to the current user. */
export function useGetApplicationManagersSuspense<TData = Awaited<ReturnType<typeof getApplicationManagers>>, TError = ErrorType<ProblemDetails>>(
  options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationManagers>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationManagers>>, TError> }
/** @summary Get managers of applications visible to the current user. */
export function useGetApplicationManagersSuspense<TData = Awaited<ReturnType<typeof getApplicationManagers>>, TError = ErrorType<ProblemDetails>>(
  options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationManagers>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
 ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationManagers>>, TError> } {

  const queryOptions = getGetApplicationManagersSuspenseQueryOptions(options)

  const query = useSuspenseQuery(queryOptions, queryClient) as  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationManagers>>, TError> };

  return withQueryKey(query, queryOptions.queryKey);
}






export const getGetApplicationUrl = (applicationId: string,) => {




  return `/applications/${applicationId}`
}

/**
 * @summary Get one visible application.
 */
export const getApplication = async (applicationId: string, options?: Parameters<typeof customFetch>[1]): Promise<ApplicationResponse> => {

  return customFetch<ApplicationResponse>(getGetApplicationUrl(applicationId),
  {
    ...options,
    method: 'GET'


  }
);}





export const getGetApplicationQueryKey = (applicationId: string,) => {
    const queryKey = [
    'applications',applicationId
    ] as const;
    return queryKey as DataTag<typeof queryKey, Awaited<ReturnType<typeof getApplication>>, ErrorType<ProblemDetails>>;
    }


export const getGetApplicationSuspenseQueryOptions = <TData = Awaited<ReturnType<typeof getApplication>>, TError = ErrorType<ProblemDetails>>(applicationId: string, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplication>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
) => {

const {query: queryOptions, request: requestOptions} = options ?? {};

  const queryKey =  queryOptions?.queryKey ?? getGetApplicationQueryKey(applicationId);



    const queryFn: QueryFunction<Awaited<ReturnType<typeof getApplication>>> = ({ signal }) => getApplication(applicationId, { signal, ...requestOptions });





   return  queryOptionsBuilder({ queryKey, ...queryOptions, queryFn: queryOptions?.queryFn ?? queryFn}) as UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplication>>, TError, TData> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplication>>, TError> } & { throwOnError?: ((this: never, error: TError) => boolean) & { readonly __inferenceOnly: never } }
}

export type GetApplicationSuspenseQueryResult = NonNullable<Awaited<ReturnType<typeof getApplication>>>
export type GetApplicationSuspenseQueryError = ErrorType<ProblemDetails>


/** @summary Get one visible application. */
export function useGetApplicationSuspense<TData = Awaited<ReturnType<typeof getApplication>>, TError = ErrorType<ProblemDetails>>(
 applicationId: string, options: { query:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplication>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplication>>, TError> }
/** @summary Get one visible application. */
export function useGetApplicationSuspense<TData = Awaited<ReturnType<typeof getApplication>>, TError = ErrorType<ProblemDetails>>(
 applicationId: string, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplication>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplication>>, TError> }
/** @summary Get one visible application. */
export function useGetApplicationSuspense<TData = Awaited<ReturnType<typeof getApplication>>, TError = ErrorType<ProblemDetails>>(
 applicationId: string, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplication>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplication>>, TError> }
/** @summary Get one visible application. */
export function useGetApplicationSuspense<TData = Awaited<ReturnType<typeof getApplication>>, TError = ErrorType<ProblemDetails>>(
 applicationId: string, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplication>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
 ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplication>>, TError> } {

  const queryOptions = getGetApplicationSuspenseQueryOptions(applicationId,options)

  const query = useSuspenseQuery(queryOptions, queryClient) as  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplication>>, TError> };

  return withQueryKey(query, queryOptions.queryKey);
}






export const getGetApplicationCruiseUrl = (applicationId: string,) => {




  return `/applications/${applicationId}/cruise`
}

/**
 * @summary Get the visible cruise linked to an application.
 */
export const getApplicationCruise = async (applicationId: string, options?: Parameters<typeof customFetch>[1]): Promise<ApplicationCruiseResponse> => {

  return customFetch<ApplicationCruiseResponse>(getGetApplicationCruiseUrl(applicationId),
  {
    ...options,
    method: 'GET'


  }
);}





export const getGetApplicationCruiseQueryKey = (applicationId: string,) => {
    const queryKey = [
    'applications',applicationId,'cruise'
    ] as const;
    return queryKey as DataTag<typeof queryKey, Awaited<ReturnType<typeof getApplicationCruise>>, ErrorType<ProblemDetails>>;
    }


export const getGetApplicationCruiseSuspenseQueryOptions = <TData = Awaited<ReturnType<typeof getApplicationCruise>>, TError = ErrorType<ProblemDetails>>(applicationId: string, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationCruise>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
) => {

const {query: queryOptions, request: requestOptions} = options ?? {};

  const queryKey =  queryOptions?.queryKey ?? getGetApplicationCruiseQueryKey(applicationId);



    const queryFn: QueryFunction<Awaited<ReturnType<typeof getApplicationCruise>>> = ({ signal }) => getApplicationCruise(applicationId, { signal, ...requestOptions });





   return  queryOptionsBuilder({ queryKey, ...queryOptions, queryFn: queryOptions?.queryFn ?? queryFn}) as UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationCruise>>, TError, TData> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationCruise>>, TError> } & { throwOnError?: ((this: never, error: TError) => boolean) & { readonly __inferenceOnly: never } }
}

export type GetApplicationCruiseSuspenseQueryResult = NonNullable<Awaited<ReturnType<typeof getApplicationCruise>>>
export type GetApplicationCruiseSuspenseQueryError = ErrorType<ProblemDetails>


/** @summary Get the visible cruise linked to an application. */
export function useGetApplicationCruiseSuspense<TData = Awaited<ReturnType<typeof getApplicationCruise>>, TError = ErrorType<ProblemDetails>>(
 applicationId: string, options: { query:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationCruise>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationCruise>>, TError> }
/** @summary Get the visible cruise linked to an application. */
export function useGetApplicationCruiseSuspense<TData = Awaited<ReturnType<typeof getApplicationCruise>>, TError = ErrorType<ProblemDetails>>(
 applicationId: string, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationCruise>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationCruise>>, TError> }
/** @summary Get the visible cruise linked to an application. */
export function useGetApplicationCruiseSuspense<TData = Awaited<ReturnType<typeof getApplicationCruise>>, TError = ErrorType<ProblemDetails>>(
 applicationId: string, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationCruise>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationCruise>>, TError> }
/** @summary Get the visible cruise linked to an application. */
export function useGetApplicationCruiseSuspense<TData = Awaited<ReturnType<typeof getApplicationCruise>>, TError = ErrorType<ProblemDetails>>(
 applicationId: string, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationCruise>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
 ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationCruise>>, TError> } {

  const queryOptions = getGetApplicationCruiseSuspenseQueryOptions(applicationId,options)

  const query = useSuspenseQuery(queryOptions, queryClient) as  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationCruise>>, TError> };

  return withQueryKey(query, queryOptions.queryKey);
}






export const getGetApplicationEvaluationUrl = (applicationId: string,) => {




  return `/applications/${applicationId}/evaluation`
}

/**
 * @summary Get application evaluation details.
 */
export const getApplicationEvaluation = async (applicationId: string, options?: Parameters<typeof customFetch>[1]): Promise<CruiseApplicationEvaluation> => {

  return customFetch<CruiseApplicationEvaluation>(getGetApplicationEvaluationUrl(applicationId),
  {
    ...options,
    method: 'GET'


  }
);}





export const getGetApplicationEvaluationQueryKey = (applicationId: string,) => {
    const queryKey = [
    'applications',applicationId,'evaluation'
    ] as const;
    return queryKey as DataTag<typeof queryKey, Awaited<ReturnType<typeof getApplicationEvaluation>>, ErrorType<ProblemDetails>>;
    }


export const getGetApplicationEvaluationSuspenseQueryOptions = <TData = Awaited<ReturnType<typeof getApplicationEvaluation>>, TError = ErrorType<ProblemDetails>>(applicationId: string, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationEvaluation>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
) => {

const {query: queryOptions, request: requestOptions} = options ?? {};

  const queryKey =  queryOptions?.queryKey ?? getGetApplicationEvaluationQueryKey(applicationId);



    const queryFn: QueryFunction<Awaited<ReturnType<typeof getApplicationEvaluation>>> = ({ signal }) => getApplicationEvaluation(applicationId, { signal, ...requestOptions });





   return  queryOptionsBuilder({ queryKey, ...queryOptions, queryFn: queryOptions?.queryFn ?? queryFn}) as UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationEvaluation>>, TError, TData> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationEvaluation>>, TError> } & { throwOnError?: ((this: never, error: TError) => boolean) & { readonly __inferenceOnly: never } }
}

export type GetApplicationEvaluationSuspenseQueryResult = NonNullable<Awaited<ReturnType<typeof getApplicationEvaluation>>>
export type GetApplicationEvaluationSuspenseQueryError = ErrorType<ProblemDetails>


/** @summary Get application evaluation details. */
export function useGetApplicationEvaluationSuspense<TData = Awaited<ReturnType<typeof getApplicationEvaluation>>, TError = ErrorType<ProblemDetails>>(
 applicationId: string, options: { query:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationEvaluation>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationEvaluation>>, TError> }
/** @summary Get application evaluation details. */
export function useGetApplicationEvaluationSuspense<TData = Awaited<ReturnType<typeof getApplicationEvaluation>>, TError = ErrorType<ProblemDetails>>(
 applicationId: string, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationEvaluation>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationEvaluation>>, TError> }
/** @summary Get application evaluation details. */
export function useGetApplicationEvaluationSuspense<TData = Awaited<ReturnType<typeof getApplicationEvaluation>>, TError = ErrorType<ProblemDetails>>(
 applicationId: string, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationEvaluation>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationEvaluation>>, TError> }
/** @summary Get application evaluation details. */
export function useGetApplicationEvaluationSuspense<TData = Awaited<ReturnType<typeof getApplicationEvaluation>>, TError = ErrorType<ProblemDetails>>(
 applicationId: string, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationEvaluation>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
 ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationEvaluation>>, TError> } {

  const queryOptions = getGetApplicationEvaluationSuspenseQueryOptions(applicationId,options)

  const query = useSuspenseQuery(queryOptions, queryClient) as  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationEvaluation>>, TError> };

  return withQueryKey(query, queryOptions.queryKey);
}






export const getUpdateApplicationDecisionUrl = (applicationId: string,) => {




  return `/applications/${applicationId}/decision`
}

/**
 * @summary Accept or reject an application.
 */
export const updateApplicationDecision = async (applicationId: string,
    applicationDecisionRequest: ApplicationDecisionRequest, options?: Parameters<typeof customFetch>[1]): Promise<void> => {

  return customFetch<void>(getUpdateApplicationDecisionUrl(applicationId),
  {
    ...options,
    method: 'PUT',
    headers: getHeaders({ 'Content-Type': 'application/json' }, options?.headers),
    body: JSON.stringify(applicationDecisionRequest)
  }
);}





export const getUpdateApplicationDecisionMutationKey = () => ['updateApplicationDecision'] as const;

export const getUpdateApplicationDecisionMutationOptions = <TError = ErrorType<ProblemDetails>,
    TContext = unknown>(options?: { mutation?:UseMutationOptions<Awaited<ReturnType<typeof updateApplicationDecision>>, TError,UpdateApplicationDecisionMutationVariables, TContext>, request?: SecondParameter<typeof customFetch>}
): UseMutationOptions<Awaited<ReturnType<typeof updateApplicationDecision>>, TError,UpdateApplicationDecisionMutationVariables, TContext> => {

const mutationKey = getUpdateApplicationDecisionMutationKey();
const {mutation: mutationOptions, request: requestOptions} = options ?
      options.mutation && 'mutationKey' in options.mutation && options.mutation.mutationKey ?
      options
      : {...options, mutation: {...options.mutation, mutationKey}}
      : {mutation: { mutationKey, }, request: undefined};




      const mutationFn: MutationFunction<Awaited<ReturnType<typeof updateApplicationDecision>>, UpdateApplicationDecisionMutationVariables> = (props) => {
          const {applicationId,data} = props ?? {};

          return  updateApplicationDecision(applicationId,data,requestOptions)
        }






  return  { mutationFn, ...mutationOptions }}

    export type UpdateApplicationDecisionMutationResult = NonNullable<Awaited<ReturnType<typeof updateApplicationDecision>>>
    export type UpdateApplicationDecisionMutationBody = ApplicationDecisionRequest
    export type UpdateApplicationDecisionMutationError = ErrorType<ProblemDetails>
    export type UpdateApplicationDecisionMutationVariables = {applicationId: string;data: ApplicationDecisionRequest}

    /** @summary Accept or reject an application. */
export const useUpdateApplicationDecision = <TError = ErrorType<ProblemDetails>,
    TContext = unknown>(options?: { mutation?:UseMutationOptions<Awaited<ReturnType<typeof updateApplicationDecision>>, TError,UpdateApplicationDecisionMutationVariables, TContext>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient): UseMutationResult<
        Awaited<ReturnType<typeof updateApplicationDecision>>,
        TError,
        UpdateApplicationDecisionMutationVariables,
        TContext
      > => {
      return useMutation(getUpdateApplicationDecisionMutationOptions(options), queryClient);
    }
    export const getGetApplicationsForCruisePlanningUrl = (params?: GetApplicationsForCruisePlanningParams,) => {
  const normalizedParams = new URLSearchParams();

  Object.entries(params || {}).forEach(([key, value]) => {

    if (value !== undefined) {
      normalizedParams.append(key, value === null ? 'null' : String(value))
    }
  });

  const stringifiedParams = normalizedParams.toString();

  return stringifiedParams.length > 0 ? `/applications/for-cruise-planning?${stringifiedParams}` : `/applications/for-cruise-planning`
}

/**
 * @summary Get applications eligible for cruise planning.
 */
export const getApplicationsForCruisePlanning = async (params?: GetApplicationsForCruisePlanningParams, options?: Parameters<typeof customFetch>[1]): Promise<CruiseApplicationCandidateResponse[]> => {

  return customFetch<CruiseApplicationCandidateResponse[]>(getGetApplicationsForCruisePlanningUrl(params),
  {
    ...options,
    method: 'GET'


  }
);}





export const getGetApplicationsForCruisePlanningQueryKey = (params?: GetApplicationsForCruisePlanningParams,) => {
    const queryKey = [
    'applications','for-cruise-planning', ...(params ? [params] : [])
    ] as const;
    return queryKey as DataTag<typeof queryKey, Awaited<ReturnType<typeof getApplicationsForCruisePlanning>>, ErrorType<ProblemDetails>>;
    }


export const getGetApplicationsForCruisePlanningSuspenseQueryOptions = <TData = Awaited<ReturnType<typeof getApplicationsForCruisePlanning>>, TError = ErrorType<ProblemDetails>>(params?: GetApplicationsForCruisePlanningParams, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationsForCruisePlanning>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
) => {

const {query: queryOptions, request: requestOptions} = options ?? {};

  const queryKey =  queryOptions?.queryKey ?? getGetApplicationsForCruisePlanningQueryKey(params);



    const queryFn: QueryFunction<Awaited<ReturnType<typeof getApplicationsForCruisePlanning>>> = ({ signal }) => getApplicationsForCruisePlanning(params, { signal, ...requestOptions });





   return  queryOptionsBuilder({ queryKey, ...queryOptions, queryFn: queryOptions?.queryFn ?? queryFn}) as UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationsForCruisePlanning>>, TError, TData> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationsForCruisePlanning>>, TError> } & { throwOnError?: ((this: never, error: TError) => boolean) & { readonly __inferenceOnly: never } }
}

export type GetApplicationsForCruisePlanningSuspenseQueryResult = NonNullable<Awaited<ReturnType<typeof getApplicationsForCruisePlanning>>>
export type GetApplicationsForCruisePlanningSuspenseQueryError = ErrorType<ProblemDetails>


/** @summary Get applications eligible for cruise planning. */
export function useGetApplicationsForCruisePlanningSuspense<TData = Awaited<ReturnType<typeof getApplicationsForCruisePlanning>>, TError = ErrorType<ProblemDetails>>(
 params: undefined |  GetApplicationsForCruisePlanningParams, options: { query:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationsForCruisePlanning>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationsForCruisePlanning>>, TError> }
/** @summary Get applications eligible for cruise planning. */
export function useGetApplicationsForCruisePlanningSuspense<TData = Awaited<ReturnType<typeof getApplicationsForCruisePlanning>>, TError = ErrorType<ProblemDetails>>(
 params?: GetApplicationsForCruisePlanningParams, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationsForCruisePlanning>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationsForCruisePlanning>>, TError> }
/** @summary Get applications eligible for cruise planning. */
export function useGetApplicationsForCruisePlanningSuspense<TData = Awaited<ReturnType<typeof getApplicationsForCruisePlanning>>, TError = ErrorType<ProblemDetails>>(
 params?: GetApplicationsForCruisePlanningParams, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationsForCruisePlanning>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationsForCruisePlanning>>, TError> }
/** @summary Get applications eligible for cruise planning. */
export function useGetApplicationsForCruisePlanningSuspense<TData = Awaited<ReturnType<typeof getApplicationsForCruisePlanning>>, TError = ErrorType<ProblemDetails>>(
 params?: GetApplicationsForCruisePlanningParams, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationsForCruisePlanning>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
 ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationsForCruisePlanning>>, TError> } {

  const queryOptions = getGetApplicationsForCruisePlanningSuspenseQueryOptions(params,options)

  const query = useSuspenseQuery(queryOptions, queryClient) as  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationsForCruisePlanning>>, TError> };

  return withQueryKey(query, queryOptions.queryKey);
}






export const getGetApplicationFormAContextUrl = (params?: GetApplicationFormAContextParams,) => {
  const normalizedParams = new URLSearchParams();

  Object.entries(params || {}).forEach(([key, value]) => {

    if (value !== undefined) {
      normalizedParams.append(key, value === null ? 'null' : String(value))
    }
  });

  const stringifiedParams = normalizedParams.toString();

  return stringifiedParams.length > 0 ? `/applications/form-a/context?${stringifiedParams}` : `/applications/form-a/context`
}

/**
 * @summary Get authenticated Form A context.
 */
export const getApplicationFormAContext = async (params?: GetApplicationFormAContextParams, options?: Parameters<typeof customFetch>[1]): Promise<FormAOptions> => {

  return customFetch<FormAOptions>(getGetApplicationFormAContextUrl(params),
  {
    ...options,
    method: 'GET'


  }
);}





export const getGetApplicationFormAContextQueryKey = (params?: GetApplicationFormAContextParams,) => {
    const queryKey = [
    'applications','form-a','context', ...(params ? [params] : [])
    ] as const;
    return queryKey as DataTag<typeof queryKey, Awaited<ReturnType<typeof getApplicationFormAContext>>, ErrorType<ProblemDetails>>;
    }


export const getGetApplicationFormAContextSuspenseQueryOptions = <TData = Awaited<ReturnType<typeof getApplicationFormAContext>>, TError = ErrorType<ProblemDetails>>(params?: GetApplicationFormAContextParams, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFormAContext>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
) => {

const {query: queryOptions, request: requestOptions} = options ?? {};

  const queryKey =  queryOptions?.queryKey ?? getGetApplicationFormAContextQueryKey(params);



    const queryFn: QueryFunction<Awaited<ReturnType<typeof getApplicationFormAContext>>> = ({ signal }) => getApplicationFormAContext(params, { signal, ...requestOptions });





   return  queryOptionsBuilder({ queryKey, ...queryOptions, queryFn: queryOptions?.queryFn ?? queryFn}) as UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFormAContext>>, TError, TData> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFormAContext>>, TError> } & { throwOnError?: ((this: never, error: TError) => boolean) & { readonly __inferenceOnly: never } }
}

export type GetApplicationFormAContextSuspenseQueryResult = NonNullable<Awaited<ReturnType<typeof getApplicationFormAContext>>>
export type GetApplicationFormAContextSuspenseQueryError = ErrorType<ProblemDetails>


/** @summary Get authenticated Form A context. */
export function useGetApplicationFormAContextSuspense<TData = Awaited<ReturnType<typeof getApplicationFormAContext>>, TError = ErrorType<ProblemDetails>>(
 params: undefined |  GetApplicationFormAContextParams, options: { query:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFormAContext>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFormAContext>>, TError> }
/** @summary Get authenticated Form A context. */
export function useGetApplicationFormAContextSuspense<TData = Awaited<ReturnType<typeof getApplicationFormAContext>>, TError = ErrorType<ProblemDetails>>(
 params?: GetApplicationFormAContextParams, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFormAContext>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFormAContext>>, TError> }
/** @summary Get authenticated Form A context. */
export function useGetApplicationFormAContextSuspense<TData = Awaited<ReturnType<typeof getApplicationFormAContext>>, TError = ErrorType<ProblemDetails>>(
 params?: GetApplicationFormAContextParams, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFormAContext>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFormAContext>>, TError> }
/** @summary Get authenticated Form A context. */
export function useGetApplicationFormAContextSuspense<TData = Awaited<ReturnType<typeof getApplicationFormAContext>>, TError = ErrorType<ProblemDetails>>(
 params?: GetApplicationFormAContextParams, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFormAContext>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
 ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFormAContext>>, TError> } {

  const queryOptions = getGetApplicationFormAContextSuspenseQueryOptions(params,options)

  const query = useSuspenseQuery(queryOptions, queryClient) as  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFormAContext>>, TError> };

  return withQueryKey(query, queryOptions.queryKey);
}






export const getGetApplicationFormBContextUrl = () => {




  return `/applications/form-b/context`
}

/**
 * @summary Get authenticated Form B context.
 */
export const getApplicationFormBContext = async ( options?: Parameters<typeof customFetch>[1]): Promise<FormBOptions> => {

  return customFetch<FormBOptions>(getGetApplicationFormBContextUrl(),
  {
    ...options,
    method: 'GET'


  }
);}





export const getGetApplicationFormBContextQueryKey = () => {
    const queryKey = [
    'applications','form-b','context'
    ] as const;
    return queryKey as DataTag<typeof queryKey, Awaited<ReturnType<typeof getApplicationFormBContext>>, ErrorType<ProblemDetails>>;
    }


export const getGetApplicationFormBContextSuspenseQueryOptions = <TData = Awaited<ReturnType<typeof getApplicationFormBContext>>, TError = ErrorType<ProblemDetails>>( options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFormBContext>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
) => {

const {query: queryOptions, request: requestOptions} = options ?? {};

  const queryKey =  queryOptions?.queryKey ?? getGetApplicationFormBContextQueryKey();



    const queryFn: QueryFunction<Awaited<ReturnType<typeof getApplicationFormBContext>>> = ({ signal }) => getApplicationFormBContext({ signal, ...requestOptions });





   return  queryOptionsBuilder({ queryKey, ...queryOptions, queryFn: queryOptions?.queryFn ?? queryFn}) as UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFormBContext>>, TError, TData> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFormBContext>>, TError> } & { throwOnError?: ((this: never, error: TError) => boolean) & { readonly __inferenceOnly: never } }
}

export type GetApplicationFormBContextSuspenseQueryResult = NonNullable<Awaited<ReturnType<typeof getApplicationFormBContext>>>
export type GetApplicationFormBContextSuspenseQueryError = ErrorType<ProblemDetails>


/** @summary Get authenticated Form B context. */
export function useGetApplicationFormBContextSuspense<TData = Awaited<ReturnType<typeof getApplicationFormBContext>>, TError = ErrorType<ProblemDetails>>(
  options: { query:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFormBContext>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFormBContext>>, TError> }
/** @summary Get authenticated Form B context. */
export function useGetApplicationFormBContextSuspense<TData = Awaited<ReturnType<typeof getApplicationFormBContext>>, TError = ErrorType<ProblemDetails>>(
  options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFormBContext>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFormBContext>>, TError> }
/** @summary Get authenticated Form B context. */
export function useGetApplicationFormBContextSuspense<TData = Awaited<ReturnType<typeof getApplicationFormBContext>>, TError = ErrorType<ProblemDetails>>(
  options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFormBContext>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFormBContext>>, TError> }
/** @summary Get authenticated Form B context. */
export function useGetApplicationFormBContextSuspense<TData = Awaited<ReturnType<typeof getApplicationFormBContext>>, TError = ErrorType<ProblemDetails>>(
  options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFormBContext>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
 ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFormBContext>>, TError> } {

  const queryOptions = getGetApplicationFormBContextSuspenseQueryOptions(options)

  const query = useSuspenseQuery(queryOptions, queryClient) as  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFormBContext>>, TError> };

  return withQueryKey(query, queryOptions.queryKey);
}






export const getGetHistoricalContractScansUrl = (contractId: string,) => {




  return `/applications/contracts/${contractId}/scans`
}

/**
 * @summary Get scans for a historical contract.
 */
export const getHistoricalContractScans = async (contractId: string, options?: Parameters<typeof customFetch>[1]): Promise<FileContent[]> => {

  return customFetch<FileContent[]>(getGetHistoricalContractScansUrl(contractId),
  {
    ...options,
    method: 'GET'


  }
);}





export const getGetHistoricalContractScansQueryKey = (contractId: string,) => {
    const queryKey = [
    'applications','contracts',contractId,'scans'
    ] as const;
    return queryKey as DataTag<typeof queryKey, Awaited<ReturnType<typeof getHistoricalContractScans>>, ErrorType<ProblemDetails>>;
    }


export const getGetHistoricalContractScansSuspenseQueryOptions = <TData = Awaited<ReturnType<typeof getHistoricalContractScans>>, TError = ErrorType<ProblemDetails>>(contractId: string, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getHistoricalContractScans>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
) => {

const {query: queryOptions, request: requestOptions} = options ?? {};

  const queryKey =  queryOptions?.queryKey ?? getGetHistoricalContractScansQueryKey(contractId);



    const queryFn: QueryFunction<Awaited<ReturnType<typeof getHistoricalContractScans>>> = ({ signal }) => getHistoricalContractScans(contractId, { signal, ...requestOptions });





   return  queryOptionsBuilder({ queryKey, ...queryOptions, queryFn: queryOptions?.queryFn ?? queryFn}) as UseSuspenseQueryOptions<Awaited<ReturnType<typeof getHistoricalContractScans>>, TError, TData> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getHistoricalContractScans>>, TError> } & { throwOnError?: ((this: never, error: TError) => boolean) & { readonly __inferenceOnly: never } }
}

export type GetHistoricalContractScansSuspenseQueryResult = NonNullable<Awaited<ReturnType<typeof getHistoricalContractScans>>>
export type GetHistoricalContractScansSuspenseQueryError = ErrorType<ProblemDetails>


/** @summary Get scans for a historical contract. */
export function useGetHistoricalContractScansSuspense<TData = Awaited<ReturnType<typeof getHistoricalContractScans>>, TError = ErrorType<ProblemDetails>>(
 contractId: string, options: { query:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getHistoricalContractScans>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getHistoricalContractScans>>, TError> }
/** @summary Get scans for a historical contract. */
export function useGetHistoricalContractScansSuspense<TData = Awaited<ReturnType<typeof getHistoricalContractScans>>, TError = ErrorType<ProblemDetails>>(
 contractId: string, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getHistoricalContractScans>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getHistoricalContractScans>>, TError> }
/** @summary Get scans for a historical contract. */
export function useGetHistoricalContractScansSuspense<TData = Awaited<ReturnType<typeof getHistoricalContractScans>>, TError = ErrorType<ProblemDetails>>(
 contractId: string, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getHistoricalContractScans>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getHistoricalContractScans>>, TError> }
/** @summary Get scans for a historical contract. */
export function useGetHistoricalContractScansSuspense<TData = Awaited<ReturnType<typeof getHistoricalContractScans>>, TError = ErrorType<ProblemDetails>>(
 contractId: string, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getHistoricalContractScans>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
 ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getHistoricalContractScans>>, TError> } {

  const queryOptions = getGetHistoricalContractScansSuspenseQueryOptions(contractId,options)

  const query = useSuspenseQuery(queryOptions, queryClient) as  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getHistoricalContractScans>>, TError> };

  return withQueryKey(query, queryOptions.queryKey);
}






export const getGetApplicationFormAUrl = (applicationId: string,) => {




  return `/applications/${applicationId}/form-a`
}

/**
 * @summary Get Form A.
 */
export const getApplicationFormA = async (applicationId: string, options?: Parameters<typeof customFetch>[1]): Promise<FormAFields> => {

  return customFetch<FormAFields>(getGetApplicationFormAUrl(applicationId),
  {
    ...options,
    method: 'GET'


  }
);}





export const getGetApplicationFormAQueryKey = (applicationId: string,) => {
    const queryKey = [
    'applications',applicationId,'form-a'
    ] as const;
    return queryKey as DataTag<typeof queryKey, Awaited<ReturnType<typeof getApplicationFormA>>, ErrorType<ProblemDetails>>;
    }


export const getGetApplicationFormASuspenseQueryOptions = <TData = Awaited<ReturnType<typeof getApplicationFormA>>, TError = ErrorType<ProblemDetails>>(applicationId: string, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFormA>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
) => {

const {query: queryOptions, request: requestOptions} = options ?? {};

  const queryKey =  queryOptions?.queryKey ?? getGetApplicationFormAQueryKey(applicationId);



    const queryFn: QueryFunction<Awaited<ReturnType<typeof getApplicationFormA>>> = ({ signal }) => getApplicationFormA(applicationId, { signal, ...requestOptions });





   return  queryOptionsBuilder({ queryKey, ...queryOptions, queryFn: queryOptions?.queryFn ?? queryFn}) as UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFormA>>, TError, TData> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFormA>>, TError> } & { throwOnError?: ((this: never, error: TError) => boolean) & { readonly __inferenceOnly: never } }
}

export type GetApplicationFormASuspenseQueryResult = NonNullable<Awaited<ReturnType<typeof getApplicationFormA>>>
export type GetApplicationFormASuspenseQueryError = ErrorType<ProblemDetails>


/** @summary Get Form A. */
export function useGetApplicationFormASuspense<TData = Awaited<ReturnType<typeof getApplicationFormA>>, TError = ErrorType<ProblemDetails>>(
 applicationId: string, options: { query:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFormA>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFormA>>, TError> }
/** @summary Get Form A. */
export function useGetApplicationFormASuspense<TData = Awaited<ReturnType<typeof getApplicationFormA>>, TError = ErrorType<ProblemDetails>>(
 applicationId: string, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFormA>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFormA>>, TError> }
/** @summary Get Form A. */
export function useGetApplicationFormASuspense<TData = Awaited<ReturnType<typeof getApplicationFormA>>, TError = ErrorType<ProblemDetails>>(
 applicationId: string, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFormA>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFormA>>, TError> }
/** @summary Get Form A. */
export function useGetApplicationFormASuspense<TData = Awaited<ReturnType<typeof getApplicationFormA>>, TError = ErrorType<ProblemDetails>>(
 applicationId: string, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFormA>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
 ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFormA>>, TError> } {

  const queryOptions = getGetApplicationFormASuspenseQueryOptions(applicationId,options)

  const query = useSuspenseQuery(queryOptions, queryClient) as  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFormA>>, TError> };

  return withQueryKey(query, queryOptions.queryKey);
}






export const getUpdateApplicationFormAUrl = (applicationId: string,) => {




  return `/applications/${applicationId}/form-a`
}

/**
 * @summary Update Form A.
 */
export const updateApplicationFormA = async (applicationId: string,
    formAWriteRequest: FormAWriteRequest, options?: Parameters<typeof customFetch>[1]): Promise<RevisionResponse> => {

  return customFetch<RevisionResponse>(getUpdateApplicationFormAUrl(applicationId),
  {
    ...options,
    method: 'PUT',
    headers: getHeaders({ 'Content-Type': 'application/json' }, options?.headers),
    body: JSON.stringify(formAWriteRequest)
  }
);}





export const getUpdateApplicationFormAMutationKey = () => ['updateApplicationFormA'] as const;

export const getUpdateApplicationFormAMutationOptions = <TError = ErrorType<ProblemDetails>,
    TContext = unknown>(options?: { mutation?:UseMutationOptions<Awaited<ReturnType<typeof updateApplicationFormA>>, TError,UpdateApplicationFormAMutationVariables, TContext>, request?: SecondParameter<typeof customFetch>}
): UseMutationOptions<Awaited<ReturnType<typeof updateApplicationFormA>>, TError,UpdateApplicationFormAMutationVariables, TContext> => {

const mutationKey = getUpdateApplicationFormAMutationKey();
const {mutation: mutationOptions, request: requestOptions} = options ?
      options.mutation && 'mutationKey' in options.mutation && options.mutation.mutationKey ?
      options
      : {...options, mutation: {...options.mutation, mutationKey}}
      : {mutation: { mutationKey, }, request: undefined};




      const mutationFn: MutationFunction<Awaited<ReturnType<typeof updateApplicationFormA>>, UpdateApplicationFormAMutationVariables> = (props) => {
          const {applicationId,data} = props ?? {};

          return  updateApplicationFormA(applicationId,data,requestOptions)
        }






  return  { mutationFn, ...mutationOptions }}

    export type UpdateApplicationFormAMutationResult = NonNullable<Awaited<ReturnType<typeof updateApplicationFormA>>>
    export type UpdateApplicationFormAMutationBody = FormAWriteRequest
    export type UpdateApplicationFormAMutationError = ErrorType<ProblemDetails>
    export type UpdateApplicationFormAMutationVariables = {applicationId: string;data: FormAWriteRequest}

    /** @summary Update Form A. */
export const useUpdateApplicationFormA = <TError = ErrorType<ProblemDetails>,
    TContext = unknown>(options?: { mutation?:UseMutationOptions<Awaited<ReturnType<typeof updateApplicationFormA>>, TError,UpdateApplicationFormAMutationVariables, TContext>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient): UseMutationResult<
        Awaited<ReturnType<typeof updateApplicationFormA>>,
        TError,
        UpdateApplicationFormAMutationVariables,
        TContext
      > => {
      return useMutation(getUpdateApplicationFormAMutationOptions(options), queryClient);
    }
    export const getGetApplicationFormBUrl = (applicationId: string,) => {




  return `/applications/${applicationId}/form-b`
}

/**
 * @summary Get Form B.
 */
export const getApplicationFormB = async (applicationId: string, options?: Parameters<typeof customFetch>[1]): Promise<FormBFields> => {

  return customFetch<FormBFields>(getGetApplicationFormBUrl(applicationId),
  {
    ...options,
    method: 'GET'


  }
);}





export const getGetApplicationFormBQueryKey = (applicationId: string,) => {
    const queryKey = [
    'applications',applicationId,'form-b'
    ] as const;
    return queryKey as DataTag<typeof queryKey, Awaited<ReturnType<typeof getApplicationFormB>>, ErrorType<ProblemDetails>>;
    }


export const getGetApplicationFormBSuspenseQueryOptions = <TData = Awaited<ReturnType<typeof getApplicationFormB>>, TError = ErrorType<ProblemDetails>>(applicationId: string, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFormB>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
) => {

const {query: queryOptions, request: requestOptions} = options ?? {};

  const queryKey =  queryOptions?.queryKey ?? getGetApplicationFormBQueryKey(applicationId);



    const queryFn: QueryFunction<Awaited<ReturnType<typeof getApplicationFormB>>> = ({ signal }) => getApplicationFormB(applicationId, { signal, ...requestOptions });





   return  queryOptionsBuilder({ queryKey, ...queryOptions, queryFn: queryOptions?.queryFn ?? queryFn}) as UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFormB>>, TError, TData> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFormB>>, TError> } & { throwOnError?: ((this: never, error: TError) => boolean) & { readonly __inferenceOnly: never } }
}

export type GetApplicationFormBSuspenseQueryResult = NonNullable<Awaited<ReturnType<typeof getApplicationFormB>>>
export type GetApplicationFormBSuspenseQueryError = ErrorType<ProblemDetails>


/** @summary Get Form B. */
export function useGetApplicationFormBSuspense<TData = Awaited<ReturnType<typeof getApplicationFormB>>, TError = ErrorType<ProblemDetails>>(
 applicationId: string, options: { query:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFormB>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFormB>>, TError> }
/** @summary Get Form B. */
export function useGetApplicationFormBSuspense<TData = Awaited<ReturnType<typeof getApplicationFormB>>, TError = ErrorType<ProblemDetails>>(
 applicationId: string, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFormB>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFormB>>, TError> }
/** @summary Get Form B. */
export function useGetApplicationFormBSuspense<TData = Awaited<ReturnType<typeof getApplicationFormB>>, TError = ErrorType<ProblemDetails>>(
 applicationId: string, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFormB>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFormB>>, TError> }
/** @summary Get Form B. */
export function useGetApplicationFormBSuspense<TData = Awaited<ReturnType<typeof getApplicationFormB>>, TError = ErrorType<ProblemDetails>>(
 applicationId: string, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFormB>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
 ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFormB>>, TError> } {

  const queryOptions = getGetApplicationFormBSuspenseQueryOptions(applicationId,options)

  const query = useSuspenseQuery(queryOptions, queryClient) as  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFormB>>, TError> };

  return withQueryKey(query, queryOptions.queryKey);
}






export const getUpdateApplicationFormBUrl = (applicationId: string,) => {




  return `/applications/${applicationId}/form-b`
}

/**
 * @summary Create or replace Form B.
 */
export const updateApplicationFormB = async (applicationId: string,
    formBWriteRequest: FormBWriteRequest, options?: Parameters<typeof customFetch>[1]): Promise<RevisionResponse> => {

  return customFetch<RevisionResponse>(getUpdateApplicationFormBUrl(applicationId),
  {
    ...options,
    method: 'PUT',
    headers: getHeaders({ 'Content-Type': 'application/json' }, options?.headers),
    body: JSON.stringify(formBWriteRequest)
  }
);}





export const getUpdateApplicationFormBMutationKey = () => ['updateApplicationFormB'] as const;

export const getUpdateApplicationFormBMutationOptions = <TError = ErrorType<ProblemDetails>,
    TContext = unknown>(options?: { mutation?:UseMutationOptions<Awaited<ReturnType<typeof updateApplicationFormB>>, TError,UpdateApplicationFormBMutationVariables, TContext>, request?: SecondParameter<typeof customFetch>}
): UseMutationOptions<Awaited<ReturnType<typeof updateApplicationFormB>>, TError,UpdateApplicationFormBMutationVariables, TContext> => {

const mutationKey = getUpdateApplicationFormBMutationKey();
const {mutation: mutationOptions, request: requestOptions} = options ?
      options.mutation && 'mutationKey' in options.mutation && options.mutation.mutationKey ?
      options
      : {...options, mutation: {...options.mutation, mutationKey}}
      : {mutation: { mutationKey, }, request: undefined};




      const mutationFn: MutationFunction<Awaited<ReturnType<typeof updateApplicationFormB>>, UpdateApplicationFormBMutationVariables> = (props) => {
          const {applicationId,data} = props ?? {};

          return  updateApplicationFormB(applicationId,data,requestOptions)
        }






  return  { mutationFn, ...mutationOptions }}

    export type UpdateApplicationFormBMutationResult = NonNullable<Awaited<ReturnType<typeof updateApplicationFormB>>>
    export type UpdateApplicationFormBMutationBody = FormBWriteRequest
    export type UpdateApplicationFormBMutationError = ErrorType<ProblemDetails>
    export type UpdateApplicationFormBMutationVariables = {applicationId: string;data: FormBWriteRequest}

    /** @summary Create or replace Form B. */
export const useUpdateApplicationFormB = <TError = ErrorType<ProblemDetails>,
    TContext = unknown>(options?: { mutation?:UseMutationOptions<Awaited<ReturnType<typeof updateApplicationFormB>>, TError,UpdateApplicationFormBMutationVariables, TContext>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient): UseMutationResult<
        Awaited<ReturnType<typeof updateApplicationFormB>>,
        TError,
        UpdateApplicationFormBMutationVariables,
        TContext
      > => {
      return useMutation(getUpdateApplicationFormBMutationOptions(options), queryClient);
    }
    export const getRefillApplicationFormBUrl = (applicationId: string,) => {




  return `/applications/${applicationId}/form-b/refill`
}

/**
 * @summary Return Form B to editable state.
 */
export const refillApplicationFormB = async (applicationId: string, options?: Parameters<typeof customFetch>[1]): Promise<void> => {

  return customFetch<void>(getRefillApplicationFormBUrl(applicationId),
  {
    ...options,
    method: 'PUT'


  }
);}





export const getRefillApplicationFormBMutationKey = () => ['refillApplicationFormB'] as const;

export const getRefillApplicationFormBMutationOptions = <TError = ErrorType<ProblemDetails>,
    TContext = unknown>(options?: { mutation?:UseMutationOptions<Awaited<ReturnType<typeof refillApplicationFormB>>, TError,RefillApplicationFormBMutationVariables, TContext>, request?: SecondParameter<typeof customFetch>}
): UseMutationOptions<Awaited<ReturnType<typeof refillApplicationFormB>>, TError,RefillApplicationFormBMutationVariables, TContext> => {

const mutationKey = getRefillApplicationFormBMutationKey();
const {mutation: mutationOptions, request: requestOptions} = options ?
      options.mutation && 'mutationKey' in options.mutation && options.mutation.mutationKey ?
      options
      : {...options, mutation: {...options.mutation, mutationKey}}
      : {mutation: { mutationKey, }, request: undefined};




      const mutationFn: MutationFunction<Awaited<ReturnType<typeof refillApplicationFormB>>, RefillApplicationFormBMutationVariables> = (props) => {
          const {applicationId} = props ?? {};

          return  refillApplicationFormB(applicationId,requestOptions)
        }






  return  { mutationFn, ...mutationOptions }}

    export type RefillApplicationFormBMutationResult = NonNullable<Awaited<ReturnType<typeof refillApplicationFormB>>>

    export type RefillApplicationFormBMutationError = ErrorType<ProblemDetails>
    export type RefillApplicationFormBMutationVariables = {applicationId: string}

    /** @summary Return Form B to editable state. */
export const useRefillApplicationFormB = <TError = ErrorType<ProblemDetails>,
    TContext = unknown>(options?: { mutation?:UseMutationOptions<Awaited<ReturnType<typeof refillApplicationFormB>>, TError,RefillApplicationFormBMutationVariables, TContext>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient): UseMutationResult<
        Awaited<ReturnType<typeof refillApplicationFormB>>,
        TError,
        RefillApplicationFormBMutationVariables,
        TContext
      > => {
      return useMutation(getRefillApplicationFormBMutationOptions(options), queryClient);
    }
    export const getGetApplicationFormCUrl = (applicationId: string,) => {




  return `/applications/${applicationId}/form-c`
}

/**
 * @summary Get Form C.
 */
export const getApplicationFormC = async (applicationId: string, options?: Parameters<typeof customFetch>[1]): Promise<FormCFields> => {

  return customFetch<FormCFields>(getGetApplicationFormCUrl(applicationId),
  {
    ...options,
    method: 'GET'


  }
);}





export const getGetApplicationFormCQueryKey = (applicationId: string,) => {
    const queryKey = [
    'applications',applicationId,'form-c'
    ] as const;
    return queryKey as DataTag<typeof queryKey, Awaited<ReturnType<typeof getApplicationFormC>>, ErrorType<ProblemDetails>>;
    }


export const getGetApplicationFormCSuspenseQueryOptions = <TData = Awaited<ReturnType<typeof getApplicationFormC>>, TError = ErrorType<ProblemDetails>>(applicationId: string, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFormC>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
) => {

const {query: queryOptions, request: requestOptions} = options ?? {};

  const queryKey =  queryOptions?.queryKey ?? getGetApplicationFormCQueryKey(applicationId);



    const queryFn: QueryFunction<Awaited<ReturnType<typeof getApplicationFormC>>> = ({ signal }) => getApplicationFormC(applicationId, { signal, ...requestOptions });





   return  queryOptionsBuilder({ queryKey, ...queryOptions, queryFn: queryOptions?.queryFn ?? queryFn}) as UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFormC>>, TError, TData> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFormC>>, TError> } & { throwOnError?: ((this: never, error: TError) => boolean) & { readonly __inferenceOnly: never } }
}

export type GetApplicationFormCSuspenseQueryResult = NonNullable<Awaited<ReturnType<typeof getApplicationFormC>>>
export type GetApplicationFormCSuspenseQueryError = ErrorType<ProblemDetails>


/** @summary Get Form C. */
export function useGetApplicationFormCSuspense<TData = Awaited<ReturnType<typeof getApplicationFormC>>, TError = ErrorType<ProblemDetails>>(
 applicationId: string, options: { query:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFormC>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFormC>>, TError> }
/** @summary Get Form C. */
export function useGetApplicationFormCSuspense<TData = Awaited<ReturnType<typeof getApplicationFormC>>, TError = ErrorType<ProblemDetails>>(
 applicationId: string, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFormC>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFormC>>, TError> }
/** @summary Get Form C. */
export function useGetApplicationFormCSuspense<TData = Awaited<ReturnType<typeof getApplicationFormC>>, TError = ErrorType<ProblemDetails>>(
 applicationId: string, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFormC>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFormC>>, TError> }
/** @summary Get Form C. */
export function useGetApplicationFormCSuspense<TData = Awaited<ReturnType<typeof getApplicationFormC>>, TError = ErrorType<ProblemDetails>>(
 applicationId: string, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationFormC>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
 ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFormC>>, TError> } {

  const queryOptions = getGetApplicationFormCSuspenseQueryOptions(applicationId,options)

  const query = useSuspenseQuery(queryOptions, queryClient) as  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationFormC>>, TError> };

  return withQueryKey(query, queryOptions.queryKey);
}






export const getUpdateApplicationFormCUrl = (applicationId: string,) => {




  return `/applications/${applicationId}/form-c`
}

/**
 * @summary Create or replace Form C.
 */
export const updateApplicationFormC = async (applicationId: string,
    formCWriteRequest: FormCWriteRequest, options?: Parameters<typeof customFetch>[1]): Promise<RevisionResponse> => {

  return customFetch<RevisionResponse>(getUpdateApplicationFormCUrl(applicationId),
  {
    ...options,
    method: 'PUT',
    headers: getHeaders({ 'Content-Type': 'application/json' }, options?.headers),
    body: JSON.stringify(formCWriteRequest)
  }
);}





export const getUpdateApplicationFormCMutationKey = () => ['updateApplicationFormC'] as const;

export const getUpdateApplicationFormCMutationOptions = <TError = ErrorType<ProblemDetails>,
    TContext = unknown>(options?: { mutation?:UseMutationOptions<Awaited<ReturnType<typeof updateApplicationFormC>>, TError,UpdateApplicationFormCMutationVariables, TContext>, request?: SecondParameter<typeof customFetch>}
): UseMutationOptions<Awaited<ReturnType<typeof updateApplicationFormC>>, TError,UpdateApplicationFormCMutationVariables, TContext> => {

const mutationKey = getUpdateApplicationFormCMutationKey();
const {mutation: mutationOptions, request: requestOptions} = options ?
      options.mutation && 'mutationKey' in options.mutation && options.mutation.mutationKey ?
      options
      : {...options, mutation: {...options.mutation, mutationKey}}
      : {mutation: { mutationKey, }, request: undefined};




      const mutationFn: MutationFunction<Awaited<ReturnType<typeof updateApplicationFormC>>, UpdateApplicationFormCMutationVariables> = (props) => {
          const {applicationId,data} = props ?? {};

          return  updateApplicationFormC(applicationId,data,requestOptions)
        }






  return  { mutationFn, ...mutationOptions }}

    export type UpdateApplicationFormCMutationResult = NonNullable<Awaited<ReturnType<typeof updateApplicationFormC>>>
    export type UpdateApplicationFormCMutationBody = FormCWriteRequest
    export type UpdateApplicationFormCMutationError = ErrorType<ProblemDetails>
    export type UpdateApplicationFormCMutationVariables = {applicationId: string;data: FormCWriteRequest}

    /** @summary Create or replace Form C. */
export const useUpdateApplicationFormC = <TError = ErrorType<ProblemDetails>,
    TContext = unknown>(options?: { mutation?:UseMutationOptions<Awaited<ReturnType<typeof updateApplicationFormC>>, TError,UpdateApplicationFormCMutationVariables, TContext>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient): UseMutationResult<
        Awaited<ReturnType<typeof updateApplicationFormC>>,
        TError,
        UpdateApplicationFormCMutationVariables,
        TContext
      > => {
      return useMutation(getUpdateApplicationFormCMutationOptions(options), queryClient);
    }
    export const getRefillApplicationFormCUrl = (applicationId: string,) => {




  return `/applications/${applicationId}/form-c/refill`
}

/**
 * @summary Return Form C to editable state.
 */
export const refillApplicationFormC = async (applicationId: string, options?: Parameters<typeof customFetch>[1]): Promise<void> => {

  return customFetch<void>(getRefillApplicationFormCUrl(applicationId),
  {
    ...options,
    method: 'PUT'


  }
);}



export const getGetApplicationSupervisorReviewUrl = (applicationId: string,
    params: GetApplicationSupervisorReviewParams,) => {
  const normalizedParams = new URLSearchParams();

  Object.entries(params || {}).forEach(([key, value]) => {

    if (value !== undefined) {
      normalizedParams.append(key, value === null ? 'null' : String(value))
    }
  });

  const stringifiedParams = normalizedParams.toString();

  return stringifiedParams.length > 0 ? `/applications/${applicationId}/supervisor-review?${stringifiedParams}` : `/applications/${applicationId}/supervisor-review`
}

/**
 * @summary Get the anonymous supervisor review view.
 */
export const getApplicationSupervisorReview = async (applicationId: string,
    params: GetApplicationSupervisorReviewParams, options?: Parameters<typeof customFetch>[1]): Promise<SupervisorReviewResponse> => {

  return customFetch<SupervisorReviewResponse>(getGetApplicationSupervisorReviewUrl(applicationId,params),
  {
    ...options,
    method: 'GET'


  }
);}





export const getGetApplicationSupervisorReviewQueryKey = (applicationId: string,
    params?: GetApplicationSupervisorReviewParams,) => {
    const queryKey = [
    'applications',applicationId,'supervisor-review', ...(params ? [params] : [])
    ] as const;
    return queryKey as DataTag<typeof queryKey, Awaited<ReturnType<typeof getApplicationSupervisorReview>>, ErrorType<ProblemDetails>>;
    }


export const getGetApplicationSupervisorReviewSuspenseQueryOptions = <TData = Awaited<ReturnType<typeof getApplicationSupervisorReview>>, TError = ErrorType<ProblemDetails>>(applicationId: string,
    params: GetApplicationSupervisorReviewParams, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationSupervisorReview>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
) => {

const {query: queryOptions, request: requestOptions} = options ?? {};

  const queryKey =  queryOptions?.queryKey ?? getGetApplicationSupervisorReviewQueryKey(applicationId,params);



    const queryFn: QueryFunction<Awaited<ReturnType<typeof getApplicationSupervisorReview>>> = ({ signal }) => getApplicationSupervisorReview(applicationId,params, { signal, ...requestOptions });





   return  queryOptionsBuilder({ queryKey, ...queryOptions, queryFn: queryOptions?.queryFn ?? queryFn}) as UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationSupervisorReview>>, TError, TData> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationSupervisorReview>>, TError> } & { throwOnError?: ((this: never, error: TError) => boolean) & { readonly __inferenceOnly: never } }
}

export type GetApplicationSupervisorReviewSuspenseQueryResult = NonNullable<Awaited<ReturnType<typeof getApplicationSupervisorReview>>>
export type GetApplicationSupervisorReviewSuspenseQueryError = ErrorType<ProblemDetails>


/** @summary Get the anonymous supervisor review view. */
export function useGetApplicationSupervisorReviewSuspense<TData = Awaited<ReturnType<typeof getApplicationSupervisorReview>>, TError = ErrorType<ProblemDetails>>(
 applicationId: string,
    params: GetApplicationSupervisorReviewParams, options: { query:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationSupervisorReview>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationSupervisorReview>>, TError> }
/** @summary Get the anonymous supervisor review view. */
export function useGetApplicationSupervisorReviewSuspense<TData = Awaited<ReturnType<typeof getApplicationSupervisorReview>>, TError = ErrorType<ProblemDetails>>(
 applicationId: string,
    params: GetApplicationSupervisorReviewParams, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationSupervisorReview>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationSupervisorReview>>, TError> }
/** @summary Get the anonymous supervisor review view. */
export function useGetApplicationSupervisorReviewSuspense<TData = Awaited<ReturnType<typeof getApplicationSupervisorReview>>, TError = ErrorType<ProblemDetails>>(
 applicationId: string,
    params: GetApplicationSupervisorReviewParams, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationSupervisorReview>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
  ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationSupervisorReview>>, TError> }
/** @summary Get the anonymous supervisor review view. */
export function useGetApplicationSupervisorReviewSuspense<TData = Awaited<ReturnType<typeof getApplicationSupervisorReview>>, TError = ErrorType<ProblemDetails>>(
 applicationId: string,
    params: GetApplicationSupervisorReviewParams, options?: { query?:Partial<UseSuspenseQueryOptions<Awaited<ReturnType<typeof getApplicationSupervisorReview>>, TError, TData>>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient
 ):  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationSupervisorReview>>, TError> } {

  const queryOptions = getGetApplicationSupervisorReviewSuspenseQueryOptions(applicationId,params,options)

  const query = useSuspenseQuery(queryOptions, queryClient) as  UseSuspenseQueryResult<TData, TError> & { queryKey: DataTag<QueryKey, Awaited<ReturnType<typeof getApplicationSupervisorReview>>, TError> };

  return withQueryKey(query, queryOptions.queryKey);
}






export const getUpdateApplicationSupervisorReviewDecisionUrl = (applicationId: string,) => {




  return `/applications/${applicationId}/supervisor-review/decision`
}

/**
 * @summary Accept or reject an application as the anonymous supervisor.
 */
export const updateApplicationSupervisorReviewDecision = async (applicationId: string,
    supervisorDecisionRequest: SupervisorDecisionRequest, options?: Parameters<typeof customFetch>[1]): Promise<void> => {

  return customFetch<void>(getUpdateApplicationSupervisorReviewDecisionUrl(applicationId),
  {
    ...options,
    method: 'PUT',
    headers: getHeaders({ 'Content-Type': 'application/json' }, options?.headers),
    body: JSON.stringify(supervisorDecisionRequest)
  }
);}





export const getUpdateApplicationSupervisorReviewDecisionMutationKey = () => ['updateApplicationSupervisorReviewDecision'] as const;

export const getUpdateApplicationSupervisorReviewDecisionMutationOptions = <TError = ErrorType<ProblemDetails>,
    TContext = unknown>(options?: { mutation?:UseMutationOptions<Awaited<ReturnType<typeof updateApplicationSupervisorReviewDecision>>, TError,UpdateApplicationSupervisorReviewDecisionMutationVariables, TContext>, request?: SecondParameter<typeof customFetch>}
): UseMutationOptions<Awaited<ReturnType<typeof updateApplicationSupervisorReviewDecision>>, TError,UpdateApplicationSupervisorReviewDecisionMutationVariables, TContext> => {

const mutationKey = getUpdateApplicationSupervisorReviewDecisionMutationKey();
const {mutation: mutationOptions, request: requestOptions} = options ?
      options.mutation && 'mutationKey' in options.mutation && options.mutation.mutationKey ?
      options
      : {...options, mutation: {...options.mutation, mutationKey}}
      : {mutation: { mutationKey, }, request: undefined};




      const mutationFn: MutationFunction<Awaited<ReturnType<typeof updateApplicationSupervisorReviewDecision>>, UpdateApplicationSupervisorReviewDecisionMutationVariables> = (props) => {
          const {applicationId,data} = props ?? {};

          return  updateApplicationSupervisorReviewDecision(applicationId,data,requestOptions)
        }






  return  { mutationFn, ...mutationOptions }}

    export type UpdateApplicationSupervisorReviewDecisionMutationResult = NonNullable<Awaited<ReturnType<typeof updateApplicationSupervisorReviewDecision>>>
    export type UpdateApplicationSupervisorReviewDecisionMutationBody = SupervisorDecisionRequest
    export type UpdateApplicationSupervisorReviewDecisionMutationError = ErrorType<ProblemDetails>
    export type UpdateApplicationSupervisorReviewDecisionMutationVariables = {applicationId: string;data: SupervisorDecisionRequest}

    /** @summary Accept or reject an application as the anonymous supervisor. */
export const useUpdateApplicationSupervisorReviewDecision = <TError = ErrorType<ProblemDetails>,
    TContext = unknown>(options?: { mutation?:UseMutationOptions<Awaited<ReturnType<typeof updateApplicationSupervisorReviewDecision>>, TError,UpdateApplicationSupervisorReviewDecisionMutationVariables, TContext>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient): UseMutationResult<
        Awaited<ReturnType<typeof updateApplicationSupervisorReviewDecision>>,
        TError,
        UpdateApplicationSupervisorReviewDecisionMutationVariables,
        TContext
      > => {
      return useMutation(getUpdateApplicationSupervisorReviewDecisionMutationOptions(options), queryClient);
    }
    export const getResendApplicationSupervisorReviewInvitationUrl = (applicationId: string,) => {




  return `/applications/${applicationId}/supervisor-review/invitation`
}

/**
 * @summary Send the supervisor review link again to the saved supervisor email.
 */
export const resendApplicationSupervisorReviewInvitation = async (applicationId: string, options?: Parameters<typeof customFetch>[1]): Promise<void> => {

  return customFetch<void>(getResendApplicationSupervisorReviewInvitationUrl(applicationId),
  {
    ...options,
    method: 'POST'


  }
);}





export const getResendApplicationSupervisorReviewInvitationMutationKey = () => ['resendApplicationSupervisorReviewInvitation'] as const;

export const getResendApplicationSupervisorReviewInvitationMutationOptions = <TError = ErrorType<ProblemDetails>,
    TContext = unknown>(options?: { mutation?:UseMutationOptions<Awaited<ReturnType<typeof resendApplicationSupervisorReviewInvitation>>, TError,ResendApplicationSupervisorReviewInvitationMutationVariables, TContext>, request?: SecondParameter<typeof customFetch>}
): UseMutationOptions<Awaited<ReturnType<typeof resendApplicationSupervisorReviewInvitation>>, TError,ResendApplicationSupervisorReviewInvitationMutationVariables, TContext> => {

const mutationKey = getResendApplicationSupervisorReviewInvitationMutationKey();
const {mutation: mutationOptions, request: requestOptions} = options ?
      options.mutation && 'mutationKey' in options.mutation && options.mutation.mutationKey ?
      options
      : {...options, mutation: {...options.mutation, mutationKey}}
      : {mutation: { mutationKey, }, request: undefined};




      const mutationFn: MutationFunction<Awaited<ReturnType<typeof resendApplicationSupervisorReviewInvitation>>, ResendApplicationSupervisorReviewInvitationMutationVariables> = (props) => {
          const {applicationId} = props ?? {};

          return  resendApplicationSupervisorReviewInvitation(applicationId,requestOptions)
        }






  return  { mutationFn, ...mutationOptions }}

    export type ResendApplicationSupervisorReviewInvitationMutationResult = NonNullable<Awaited<ReturnType<typeof resendApplicationSupervisorReviewInvitation>>>

    export type ResendApplicationSupervisorReviewInvitationMutationError = ErrorType<ProblemDetails>
    export type ResendApplicationSupervisorReviewInvitationMutationVariables = {applicationId: string}

    /** @summary Send the supervisor review link again to the saved supervisor email. */
export const useResendApplicationSupervisorReviewInvitation = <TError = ErrorType<ProblemDetails>,
    TContext = unknown>(options?: { mutation?:UseMutationOptions<Awaited<ReturnType<typeof resendApplicationSupervisorReviewInvitation>>, TError,ResendApplicationSupervisorReviewInvitationMutationVariables, TContext>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient): UseMutationResult<
        Awaited<ReturnType<typeof resendApplicationSupervisorReviewInvitation>>,
        TError,
        ResendApplicationSupervisorReviewInvitationMutationVariables,
        TContext
      > => {
      return useMutation(getResendApplicationSupervisorReviewInvitationMutationOptions(options), queryClient);
    }
    export const getUpdateApplicationSupervisorEmailUrl = (applicationId: string,) => {




  return `/applications/${applicationId}/supervisor-review/email`
}

/**
 * @summary Correct the supervisor email as the cruise manager and send a new review link.
 */
export const updateApplicationSupervisorEmail = async (applicationId: string,
    supervisorEmailUpdateRequest: SupervisorEmailUpdateRequest, options?: Parameters<typeof customFetch>[1]): Promise<RevisionResponse> => {

  return customFetch<RevisionResponse>(getUpdateApplicationSupervisorEmailUrl(applicationId),
  {
    ...options,
    method: 'PUT',
    headers: getHeaders({ 'Content-Type': 'application/json' }, options?.headers),
    body: JSON.stringify(supervisorEmailUpdateRequest)
  }
);}





export const getUpdateApplicationSupervisorEmailMutationKey = () => ['updateApplicationSupervisorEmail'] as const;

export const getUpdateApplicationSupervisorEmailMutationOptions = <TError = ErrorType<HttpValidationProblemDetails | ProblemDetails>,
    TContext = unknown>(options?: { mutation?:UseMutationOptions<Awaited<ReturnType<typeof updateApplicationSupervisorEmail>>, TError,UpdateApplicationSupervisorEmailMutationVariables, TContext>, request?: SecondParameter<typeof customFetch>}
): UseMutationOptions<Awaited<ReturnType<typeof updateApplicationSupervisorEmail>>, TError,UpdateApplicationSupervisorEmailMutationVariables, TContext> => {

const mutationKey = getUpdateApplicationSupervisorEmailMutationKey();
const {mutation: mutationOptions, request: requestOptions} = options ?
      options.mutation && 'mutationKey' in options.mutation && options.mutation.mutationKey ?
      options
      : {...options, mutation: {...options.mutation, mutationKey}}
      : {mutation: { mutationKey, }, request: undefined};




      const mutationFn: MutationFunction<Awaited<ReturnType<typeof updateApplicationSupervisorEmail>>, UpdateApplicationSupervisorEmailMutationVariables> = (props) => {
          const {applicationId,data} = props ?? {};

          return  updateApplicationSupervisorEmail(applicationId,data,requestOptions)
        }






  return  { mutationFn, ...mutationOptions }}

    export type UpdateApplicationSupervisorEmailMutationResult = NonNullable<Awaited<ReturnType<typeof updateApplicationSupervisorEmail>>>
    export type UpdateApplicationSupervisorEmailMutationBody = SupervisorEmailUpdateRequest
    export type UpdateApplicationSupervisorEmailMutationError = ErrorType<HttpValidationProblemDetails | ProblemDetails>
    export type UpdateApplicationSupervisorEmailMutationVariables = {applicationId: string;data: SupervisorEmailUpdateRequest}

    /** @summary Correct the supervisor email as the cruise manager and send a new review link. */
export const useUpdateApplicationSupervisorEmail = <TError = ErrorType<HttpValidationProblemDetails | ProblemDetails>,
    TContext = unknown>(options?: { mutation?:UseMutationOptions<Awaited<ReturnType<typeof updateApplicationSupervisorEmail>>, TError,UpdateApplicationSupervisorEmailMutationVariables, TContext>, request?: SecondParameter<typeof customFetch>}
 , queryClient?: QueryClient): UseMutationResult<
        Awaited<ReturnType<typeof updateApplicationSupervisorEmail>>,
        TError,
        UpdateApplicationSupervisorEmailMutationVariables,
        TContext
      > => {
      return useMutation(getUpdateApplicationSupervisorEmailMutationOptions(options), queryClient);
    }
