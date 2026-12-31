import { evaluate } from '@tanstack/react-form';
import { useRef } from 'react';

/** Remembers the last save the server accepted, so the unsaved-changes guard lets the user leave until the next edit. */
export function useSaveTracking() {
  const saving = useRef<{ values: unknown; accepted: boolean }>(undefined);
  return {
    start: (values: unknown) => {
      saving.current = { values, accepted: false };
    },
    finish: () => {
      if (!saving.current?.accepted) saving.current = undefined;
    },
    markSaved: (values: unknown) => {
      saving.current = { values, accepted: true };
    },
    onAccepted: () => {
      if (saving.current) saving.current.accepted = true;
    },
    isSaving: () => !!saving.current,
    acceptedValues: () => (saving.current?.accepted ? saving.current.values : undefined),
    isSaved: (values: unknown) => !!saving.current?.accepted && evaluate(values, saving.current.values),
  };
}

export type SaveTracking = ReturnType<typeof useSaveTracking>;
