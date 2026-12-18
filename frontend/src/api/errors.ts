import { CancelledError } from '@tanstack/react-query';
import { isNotFound, isRedirect } from '@tanstack/react-router';

import type { HttpValidationProblemDetails } from '@/api/generated/schemas';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly problem?: HttpValidationProblemDetails
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

let pageIsLeaving = false;
globalThis.addEventListener?.('pagehide', () => (pageIsLeaving = true));
globalThis.addEventListener?.('pageshow', () => (pageIsLeaving = false));

function causeChain(error: unknown): unknown[] {
  const chain = [error];
  for (let next = error; next instanceof Error && !(next instanceof ApiError) && next.cause && chain.length < 10;) {
    chain.push((next = next.cause));
  }
  return chain;
}

function classifyOne(error: unknown) {
  if (isNotFound(error) || isRedirect(error)) return 'control-flow';
  if (error instanceof ApiError) {
    if (error.status === 401) return 'session';
    if (error.status === 403 || error.status === 404) return 'no-access';
    if (error.status === 409) return 'refused';
    return error.status < 500 ? 'client' : 'server';
  }
  if (error instanceof CancelledError || (error instanceof Error && error.name === 'AbortError')) return 'aborted';
  if (error instanceof TypeError && /^(Failed to fetch|NetworkError|Load failed)/.test(error.message)) {
    return pageIsLeaving ? 'aborted' : 'network';
  }
  return 'unknown';
}

export function rootCause(error: unknown): unknown {
  return causeChain(error).find((cause) => classifyOne(cause) !== 'unknown') ?? error;
}

export function classifyError(error: unknown) {
  return classifyOne(rootCause(error));
}

export function responseErrorMessage(status: number, problem?: HttpValidationProblemDetails): string {
  const messages = [problem?.detail, ...Object.values(problem?.errors ?? {}).flat()]
    .map((message) => message?.trim())
    .filter((message): message is string => !!message);
  if (messages.length) return [...new Set(messages)].join('\n');
  if (status === 413) return 'Przesyłane pliki są za duże. Zmniejsz rozmiar lub liczbę załączników.';
  // The API explains every failure in `detail`; this covers proxies and other non-API responses.
  return status >= 500
    ? `Błąd serwera (${status}). Spróbuj ponownie później.`
    : `Żądanie nie powiodło się (HTTP ${status}).`;
}

export function getProblemDetail(error: unknown, fallback: string): string {
  const cause = rootCause(error);
  if (cause instanceof ApiError) return cause.message;
  if (classifyError(cause) === 'network')
    return 'Nie udało się połączyć z serwerem. Sprawdź połączenie i spróbuj ponownie.';
  return fallback;
}

export function getErrorMessage(error: unknown, context: string) {
  return `${context}: ${getProblemDetail(error, 'Nieznany błąd. Spróbuj ponownie.')}`;
}
