import * as Sentry from '@sentry/react';
import { QueryObserver } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vite-plus/test';
import { ApiError } from '@/api/errors';
import { toast } from '@/components/shared/layout/toast';
import { queryClient } from '@/integrations/tanstack/query/root-provider';

vi.mock('@sentry/react', () => ({ captureException: vi.fn() }));

afterEach(() => {
  queryClient.clear();
  vi.restoreAllMocks();
  vi.mocked(Sentry.captureException).mockClear();
});

it('refetches active queries after a successful mutation unless it opts out', async () => {
  const queryFn = vi.fn(async () => 'dane');
  const unsubscribe = new QueryObserver(queryClient, { queryKey: ['active'], queryFn }).subscribe(() => {});
  await vi.waitFor(() => expect(queryFn).toHaveBeenCalledOnce());
  const mutate = (meta?: { invalidates: boolean }) =>
    queryClient
      .getMutationCache()
      .build(queryClient, { meta, mutationFn: async () => 'ok' })
      .execute(undefined);

  await mutate({ invalidates: false });
  expect(queryFn).toHaveBeenCalledOnce();
  await mutate();
  expect(queryFn).toHaveBeenCalledTimes(2);
  unsubscribe();
});

it('loads data again when it was still being preloaded during a save', async () => {
  const preload = Promise.withResolvers<string>();
  const queryFn = vi.fn(async () => 'po zapisie').mockReturnValueOnce(preload.promise);
  const options = { queryKey: ['preloaded'], queryFn, staleTime: 30_000 };
  const preloading = queryClient.query(options);

  await queryClient
    .getMutationCache()
    .build(queryClient, { mutationFn: async () => 'ok' })
    .execute(undefined);
  preload.resolve('sprzed zapisu');

  await expect(preloading).resolves.toBe('sprzed zapisu');
  await expect(queryClient.query(options)).resolves.toBe('po zapisie');
});

it('reports failed actions that have no local error handler', async () => {
  const showError = vi.spyOn(toast, 'error').mockReturnValue('test');
  const mutation = queryClient.getMutationCache().build(queryClient, {
    mutationFn: async () => {
      throw new ApiError('Brak uprawnień do eksportu', 403);
    },
  });
  await expect(mutation.execute(undefined)).rejects.toThrow('Brak uprawnień');
  expect(showError).toHaveBeenCalledExactlyOnceWith('Operacja nie powiodła się: Brak uprawnień do eksportu');
});

it('leaves form errors to the form without a duplicate notification', async () => {
  const showError = vi.spyOn(toast, 'error').mockReturnValue('test');
  const mutation = queryClient.getMutationCache().build(queryClient, {
    meta: { handlesError: true },
    mutationFn: async () => {
      throw new ApiError('Brakuje skanu', 400);
    },
  });
  await expect(mutation.execute(undefined)).rejects.toThrow('Brakuje skanu');
  expect(showError).not.toHaveBeenCalled();
});

it('captures a locally handled failure once after retries without its variables', async () => {
  const showError = vi.spyOn(toast, 'error').mockReturnValue('test');
  const onError = vi.fn();
  const error = new ApiError('Błąd serwera (502)', 502);
  const mutation = queryClient.getMutationCache().build<unknown, Error, { email: string }, unknown>(queryClient, {
    mutationKey: ['updateApplicationFormA'],
    meta: { handlesError: true },
    onError,
    retry: 1,
    retryDelay: 0,
    mutationFn: async () => {
      throw error;
    },
  });
  await expect(mutation.execute({ email: 'private@example.com' })).rejects.toBe(error);
  expect(Sentry.captureException).toHaveBeenCalledExactlyOnceWith(error, {
    tags: { 'mutation.key': 'updateApplicationFormA', 'http.status_code': 502 },
  });
  expect(onError).toHaveBeenCalledOnce();
  expect(showError).not.toHaveBeenCalled();
});

it('leaves failed first loads to the page that needs the data', async () => {
  const showError = vi.spyOn(toast, 'error').mockReturnValue('test');
  await expect(
    queryClient.query({
      queryKey: ['failure'],
      retry: false,
      queryFn: async () => {
        throw new ApiError('Serwer niedostępny', 503);
      },
    })
  ).rejects.toThrow('Serwer niedostępny');
  expect(showError).not.toHaveBeenCalled();
});

it('reports a failed background refresh once', async () => {
  const showError = vi.spyOn(toast, 'backgroundError').mockReturnValue('test');
  queryClient.setQueryData(['stale'], 'stare dane');
  await expect(
    queryClient.query({
      queryKey: ['stale'],
      staleTime: 0,
      retry: false,
      queryFn: async () => {
        throw new ApiError('Serwer niedostępny', 503);
      },
    })
  ).rejects.toThrow('Serwer niedostępny');
  expect(showError).toHaveBeenCalledExactlyOnceWith('Nie udało się odświeżyć danych: Serwer niedostępny');
});
