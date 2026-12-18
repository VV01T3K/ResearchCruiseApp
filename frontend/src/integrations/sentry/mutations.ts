import * as Sentry from '@sentry/react';

import { ApiError, classifyError, rootCause } from '@/api/errors';

export function isRetryableFailure(failureCount: number, error: unknown): boolean {
  const kind = classifyError(error);
  return failureCount < 1 && (kind === 'server' || kind === 'network');
}

export function isReportableFailure(error: unknown): boolean {
  return ['server', 'client', 'unknown'].includes(classifyError(error));
}

function isFormValidation(error: unknown): boolean {
  const cause = rootCause(error);
  return (
    classifyError(cause) === 'client' &&
    cause instanceof ApiError &&
    Object.values(cause.problem?.errors ?? {})
      .flat()
      .some((message) => message.trim())
  );
}

export function captureMutationFailure(error: unknown, mutationKey: readonly unknown[] | undefined): void {
  if (!isReportableFailure(error) || isFormValidation(error)) return;
  const operation = mutationKey?.[0];
  const cause = rootCause(error);
  Sentry.captureException(error, {
    tags: {
      'mutation.key': typeof operation === 'string' ? operation : undefined,
      'http.status_code': cause instanceof ApiError ? cause.status : undefined,
    },
  });
}

// The SDK marks a captured error object, so a suspense query's error rethrown to a boundary isn't sent again.
export function captureQueryFailure(error: unknown, queryKey: readonly unknown[]): void {
  if (!isReportableFailure(error)) return;
  const cause = rootCause(error);
  Sentry.captureException(error, {
    tags: {
      'query.key': queryKey.filter((part) => typeof part === 'string').join('/'),
      'http.status_code': cause instanceof ApiError ? cause.status : undefined,
    },
  });
}

const reportedRefusalsKey = 'sentry.reportedRefusals';

const reportedRefusals = new Set<string>();

function markFirstReport(key: string): boolean {
  if (reportedRefusals.has(key)) return false;
  reportedRefusals.add(key);
  try {
    const reported = JSON.parse(sessionStorage.getItem(reportedRefusalsKey) ?? '[]') as string[];
    if (reported.includes(key)) return false;
    sessionStorage.setItem(reportedRefusalsKey, JSON.stringify([...reported, key]));
  } catch {
    return true;
  }
  return true;
}

export function captureHandledRefusal(operation: string, error: unknown): void {
  const cause = rootCause(error);
  const kind = classifyError(cause);
  if (!(cause instanceof ApiError) || !['no-access', 'refused'].includes(kind)) return;
  if (!markFirstReport(`${operation}:${cause.status}`)) return;
  const refusal = new Error('Expected refusal shown to the user');
  refusal.name = `Handled ${operation} refusal (HTTP ${cause.status})`;
  Sentry.captureException(refusal, {
    level: 'warning',
    fingerprint: ['handled-refusal', operation, String(cause.status)],
    tags: { operation, 'http.status_code': cause.status },
  });
}
