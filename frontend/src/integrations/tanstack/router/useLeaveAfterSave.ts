import type { AnyFormApi } from '@tanstack/react-form';
import { type NavigateOptions, useNavigate } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';

import type { SaveTracking } from '@/integrations/tanstack/router/useSaveTracking';

export function useLeaveAfterSave(
  form: Pick<AnyFormApi, 'state'>,
  saving: Pick<SaveTracking, 'markSaved' | 'isSaved'>
) {
  const navigate = useNavigate();
  const isMounted = useRef(false);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  return async (savedValues: unknown, options: NavigateOptions) => {
    if (!isMounted.current) return;
    saving.markSaved(savedValues);
    const ignoreBlocker = saving.isSaved(form.state.values);
    const navigation = navigate({ ...options, ignoreBlocker });
    // A blocked navigation never settles if the user stays, which would keep the form submitting.
    if (ignoreBlocker) await navigation;
  };
}
