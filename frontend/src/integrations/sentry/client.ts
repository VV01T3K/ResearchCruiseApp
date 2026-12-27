import {
  addBreadcrumb,
  addIntegration,
  captureMessage,
  getClient,
  getIsolationScope,
  init,
  setAttributes,
  setTag,
  setTags,
  setUser,
  tanstackRouterBrowserTracingIntegration,
  type replayIntegration,
} from '@sentry/react';
import type { RegisteredRouter } from '@tanstack/react-router';

import config from '@/config';
import { closeFeedback } from '@/integrations/sentry/feedback';
import { isReportableFailure } from '@/integrations/sentry/mutations';
import { createFormBreadcrumb, parseSampleRate, scrubSensitiveUrls } from '@/integrations/sentry/utils';
import type { UserResponse } from '@/api/generated/schemas';

type FieldMeta = { errors: Array<unknown> };

function hasSensitiveUrl(url: string): boolean {
  return scrubSensitiveUrls(url) !== url;
}

let replayOffReason: string | undefined;

function getReplay(): ReturnType<typeof replayIntegration> | undefined {
  return getClient()?.getIntegrationByName<ReturnType<typeof replayIntegration>>('Replay');
}

function replayTags(): Record<string, string | undefined> {
  const replay = getReplay();
  if (replay?.getReplayId()) return { 'replay.mode': replay.getRecordingMode() };
  return { 'replay.mode': 'off', 'replay.off_reason': replayOffReason };
}

export function initializeSentry(router: RegisteredRouter): void {
  if (!config.sentryDsn) return;
  // Replay snapshots record the page URL without an SDK hook to filter it, so token pages are never recorded.
  const replaysSessionSampleRate = parseSampleRate(config.sentryReplaysSessionSampleRate, 0);
  const validReplayRate = replaysSessionSampleRate > 0 && replaysSessionSampleRate <= 1;
  const recordReplay = validReplayRate && !hasSensitiveUrl(window.location.href);
  if (!recordReplay) replayOffReason = validReplayRate ? 'sensitive_page_load' : 'sample_rate';

  init({
    dsn: config.sentryDsn,
    // Sentry calls this option `tunnel`: events go to our own nginx proxy instead of the DSN host.
    tunnel: config.sentryProxy || undefined,
    environment: config.environment,
    release: `research-cruise-app-frontend@${config.version}`,
    // User id and roles are set explicitly in setSentryUser.
    dataCollection: { userInfo: false, cookies: false },
    integrations: [
      // Registered before replay so feedback is tagged before replay flushes its buffer and changes mode.
      {
        name: 'ReplayState',
        setup: (client) => {
          client.on('replayEnd', ({ reason }) => (replayOffReason = reason));
          client.on('beforeSendFeedback', (event) => {
            event.tags = { ...event.tags, ...replayTags() };
          });
        },
      },
      tanstackRouterBrowserTracingIntegration(router, {
        shouldCreateSpanForRequest: (url) => url !== `${config.apiUrl}/health`,
      }),
      { name: 'ScrubSensitiveUrls', processEvent: scrubSensitiveUrls, processSpan: scrubSensitiveUrls },
    ],
    tracesSampleRate: parseSampleRate(config.sentryTracesSampleRate, 0.4),
    tracePropagationTargets: [config.apiUrl],
    replaysSessionSampleRate,
    replaysOnErrorSampleRate: 1,
    beforeSend: (event, hint) => (isReportableFailure(hint.originalException) ? event : null),
  });
  if (recordReplay) {
    let pendingReplay = true;
    const attachReplay = () => {
      if (!pendingReplay || getReplay() || hasSensitiveUrl(window.location.href)) return;
      pendingReplay = false;
      void import('virtual:sentry-replay')
        .then(({ replayIntegration: createReplayIntegration }) => {
          if (hasSensitiveUrl(window.location.href)) {
            pendingReplay = true;
            replayOffReason = 'sensitive_page';
            return;
          }
          addIntegration(
            createReplayIntegration({
              maskAllText: false,
              maskAllInputs: false,
              blockAllMedia: false,
              beforeAddRecordingEvent: scrubSensitiveUrls,
            })
          );
        })
        .catch(() => {
          pendingReplay = true;
          replayOffReason = 'load_failed';
        });
    };
    pauseReplayOnSensitiveUrls(router, attachReplay);
    attachReplay();
  }
}

function pauseReplayOnSensitiveUrls(router: RegisteredRouter, attachReplay: () => void): void {
  let pausedMode: 'session' | 'buffer' | undefined;
  let stopping = Promise.resolve();
  const resume = async () => {
    const stop = stopping;
    await stop;
    const replay = getReplay();
    if (stop !== stopping || !replay || !pausedMode || hasSensitiveUrl(window.location.href)) return;
    if (pausedMode === 'session') replay.start();
    else replay.startBuffering();
    pausedMode = undefined;
  };
  const sync = (url: string) => {
    const replay = getReplay();
    if (!replay) {
      if (!hasSensitiveUrl(url)) setTimeout(attachReplay);
      return;
    }
    if (hasSensitiveUrl(url)) {
      if (pausedMode) return;
      pausedMode = replay.getRecordingMode();
      stopping = replay.stop().catch(() => undefined);
      replayOffReason = 'sensitive_page';
    } else if (pausedMode) {
      setTimeout(() => void resume());
    }
  };
  // Router pushes notify before the URL changes, so pausing precedes it and resuming waits for it.
  router.history.subscribe(({ location }) => sync(location.href));
  window.addEventListener('popstate', () => sync(window.location.href));
}

export function setSentryUser(user: UserResponse | undefined): void {
  if (!user) {
    closeFeedback();
    setUser(null);
    setTag('user.roles', undefined);
    setTag('user.multiple_roles', undefined);
    getIsolationScope().removeAttribute('user.roles').removeAttribute('user.multiple_roles');
    return;
  }

  const roles = user.roles ?? [];
  // Flags the anomaly where a user unexpectedly holds more than one role.
  const roleTags = { 'user.roles': roles.join(','), 'user.multiple_roles': roles.length > 1 };
  setUser({ id: String(user.id), roles });
  setTags(roleTags);
  setAttributes(roleTags);
}

const reportedUnreadableValues = new Set<string>();

// The value itself can be personal data, so only the field name and the page's URL are sent.
export function reportUnreadableValue(field: string): void {
  const key = `${window.location.pathname} ${field}`;
  if (reportedUnreadableValues.has(key)) return;
  reportedUnreadableValues.add(key);
  captureMessage('Unreadable stored form value', { level: 'warning', tags: { form_field: field } });
}

export function trackFormSubmit(
  formName: string,
  outcome: 'valid' | 'invalid',
  formState: { fieldMeta: Partial<Record<string, FieldMeta>> }
): void {
  addBreadcrumb(createFormBreadcrumb(formName, outcome, formState));
}
