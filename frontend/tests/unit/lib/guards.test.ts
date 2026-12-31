import type { ParsedLocation } from '@tanstack/react-router';
import { QueryClient } from '@tanstack/react-query';
import { expect, it, vi } from 'vite-plus/test';

vi.mock('@/config', () => ({ default: { apiUrl: 'https://api.test' } }));
vi.stubGlobal('window', { location: { origin: 'https://app.test' } });
const { allowOnly, safeRedirect } = await import('@/lib/guards');
const { currentUserQueryOptions } = await import('@/integrations/tanstack/query/auth');

const guestRedirect = (href: string) =>
  allowOnly
    .authenticated()({
      context: { queryClient: { query: async () => null } as unknown as QueryClient },
      location: { href } as ParsedLocation<object>,
      cause: 'enter',
    })
    .catch((error: { options: { search: object } }) => error.options.search);

it('sends guests to login with the deep link, or plain login for the home page', async () => {
  await expect(guestRedirect('/')).resolves.toEqual({});
  await expect(guestRedirect('/applications?page=2#top')).resolves.toEqual({ redirect: '/applications?page=2#top' });
});

it('checks a stale user again on a new page, but not when only the address of the open page changes', async () => {
  const queryClient = new QueryClient();
  const { queryKey } = currentUserQueryOptions();
  const guard = (cause: 'enter' | 'stay') =>
    allowOnly.authenticated()({
      context: { queryClient },
      location: { href: '/cruises' } as ParsedLocation<object>,
      cause,
    });
  queryClient.setQueryData(queryKey, { id: 'user' } as never, { updatedAt: 1 });
  const fetch = vi.fn(async () => new Response(null, { status: 503 }));
  vi.stubGlobal('fetch', fetch);

  await guard('stay');
  expect(fetch).not.toHaveBeenCalled();
  await expect(guard('enter')).rejects.toThrow();
  expect(fetch).toHaveBeenCalled();
});

it('follows only same-origin return destinations', () => {
  expect(safeRedirect('/cruises?page=2#top')).toBe('/cruises?page=2#top');
  for (const unsafe of ['https://evil.test', '//evil.test', '/\\evil.test', 'javascript:alert(1)']) {
    expect(safeRedirect(unsafe)).toBeUndefined();
  }
});
