import { Dialog } from '@base-ui/react/dialog';
import { lazy, Suspense, useEffect, useRef, useState, type RefObject } from 'react';

import { CloseButton } from '@/components/shared/Button';
import { FatalErrorBoundary } from '@/components/shared/FatalErrorBoundary';
import {
  closeFeedback,
  openFeedback,
  useCanSendFeedback,
  useFeedbackState,
  type FeedbackContext,
} from '@/integrations/sentry/feedback';

const loadFeedbackForm = () =>
  import('@/integrations/sentry/FeedbackForm').then((module) => ({ default: module.FeedbackForm }));
const preloadFeedbackForm = () => {
  void loadFeedbackForm().catch(() => undefined);
};
const FeedbackForm = lazy(loadFeedbackForm);

function FeedbackFormLoader({
  context,
  close,
  popupRef,
}: {
  context: FeedbackContext;
  close: () => void;
  popupRef: RefObject<HTMLDivElement | null>;
}) {
  useEffect(() => {
    const textarea = popupRef.current?.querySelector('textarea');
    if (textarea && document.activeElement !== textarea) {
      textarea.focus();
    }
  }, [popupRef]);

  return <FeedbackForm context={context} close={close} />;
}

export function FeedbackTab() {
  const { open, context } = useFeedbackState();
  const [hasOpened, setHasOpened] = useState(open);
  if (open && !hasOpened) setHasOpened(true);
  const tabRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  if (!useCanSendFeedback()) return null;

  return (
    <>
      <button
        ref={tabRef}
        type="button"
        aria-label="Zgłoś problem"
        onClick={() => openFeedback({ origin: 'layout' })}
        onMouseEnter={preloadFeedbackForm}
        onFocus={preloadFeedbackForm}
        className="group fixed right-0 bottom-8 z-40 flex items-center rounded-l-md bg-primary/80 py-2.5 pr-2 pl-2.5 text-sm font-medium text-inverse-foreground shadow-md transition-colors hover:cursor-pointer hover:bg-primary focus-visible:bg-primary focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:outline-hidden motion-reduce:transition-none [html:has([data-actions-section])_&]:bottom-[max(2rem,calc(var(--actions-height)+1rem))]"
      >
        <svg viewBox="0 0 50 44" fill="currentColor" className="h-4 w-4 shrink-0" aria-hidden>
          <path d="M29,2.26a4.67,4.67,0,0,0-8,0L14.42,13.53A32.21,32.21,0,0,1,32.17,40.19H27.55A27.68,27.68,0,0,0,12.09,17.47L6,28a15.92,15.92,0,0,1,9.23,12.17H4.62A.76.76,0,0,1,4,39.06l2.94-5a10.74,10.74,0,0,0-3.36-1.9l-2.91,5a4.54,4.54,0,0,0,1.69,6.24A4.66,4.66,0,0,0,4.62,44H19.15a19.4,19.4,0,0,0-8-17.31l2.31-4A23.87,23.87,0,0,1,23.76,44H36.07a35.88,35.88,0,0,0-16.41-31.8l4.67-8a.77.77,0,0,1,1.05-.27c.53.29,20.29,34.77,20.66,35.17a.76.76,0,0,1-.68,1.13H40.6q.09,1.91,0,3.81h4.78A4.59,4.59,0,0,0,50,39.43a4.49,4.49,0,0,0-.62-2.28Z" />
        </svg>
        <span
          aria-hidden
          className={`max-w-0 overflow-hidden whitespace-nowrap transition-[max-width] duration-300 ease-out motion-reduce:transition-none ${open ? '' : 'group-hover:max-w-32 group-focus-visible:max-w-32'}`}
        >
          <span className="pl-2">Zgłoś problem</span>
        </span>
      </button>
      <Dialog.Root open={open} onOpenChange={(next) => !next && closeFeedback()} modal={false} disablePointerDismissal>
        {hasOpened && (
          <Dialog.Portal keepMounted>
            <Dialog.Popup
              ref={popupRef}
              initialFocus={() => popupRef.current?.querySelector('textarea')}
              finalFocus={tabRef}
              className="fixed right-14 bottom-8 z-50 flex max-h-[calc(100dvh-var(--header-height)-3rem)] w-[calc(100vw-4.5rem)] max-w-sm origin-bottom-right flex-col overflow-hidden rounded-lg popup-surface p-4 transition-[opacity,scale] duration-200 ease-out data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 motion-reduce:transition-none [html:has([data-actions-section])_&]:bottom-[max(2rem,calc(var(--actions-height)+1rem))] [html:has([data-actions-section])_&]:max-h-[calc(100dvh-var(--header-height)-max(2rem,calc(var(--actions-height)+1rem))-1rem)]"
            >
              <header className="flex items-center justify-between">
                <Dialog.Title className="text-xl font-semibold">Zgłoś problem</Dialog.Title>
                <Dialog.Close render={<CloseButton aria-label="Zamknij" />} />
              </header>
              <Dialog.Description className="mb-4 text-sm text-muted-foreground">
                Opis, załączniki, adres strony, nagranie sesji i adres e-mail konta trafią do programistów, aby pomóc
                naprawić problem.
              </Dialog.Description>
              <FatalErrorBoundary
                fallback={
                  <p>
                    Nie udało się wczytać formularza. Odśwież stronę i spróbuj ponownie albo napisz na
                    rejsy.help@ug.edu.pl.
                  </p>
                }
              >
                <Suspense fallback={null}>
                  <FeedbackFormLoader context={context} close={closeFeedback} popupRef={popupRef} />
                </Suspense>
              </FatalErrorBoundary>
            </Dialog.Popup>
          </Dialog.Portal>
        )}
      </Dialog.Root>
    </>
  );
}
