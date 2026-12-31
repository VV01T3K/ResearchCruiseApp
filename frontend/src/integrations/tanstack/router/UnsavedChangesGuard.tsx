import { type AnyFormApi, evaluate } from '@tanstack/react-form';
import { useBlocker, useRouter } from '@tanstack/react-router';
import { useEffect, useState } from 'react';

import { Button } from '@/components/shared/Button';
import { Modal } from '@/components/shared/Modal';
import { clearFormRecovery, getFormRecovery, registerRecoverableForm } from '@/integrations/tanstack/form/recovery';
import type { SaveTracking } from '@/integrations/tanstack/router/useSaveTracking';

type Props = {
  form: Pick<AnyFormApi, 'state' | 'setFieldValue'>;
  disabled?: boolean;
  recoveryKey?: string;
  saving?: Pick<SaveTracking, 'isSaved'>;
};

export function UnsavedChangesGuard({ form, disabled = false, recoveryKey, saving }: Props) {
  const router = useRouter();
  const [recovered, setRecovered] = useState(() =>
    recoveryKey && !disabled ? getFormRecovery(recoveryKey) : undefined
  );

  useEffect(() => {
    return recoveryKey && !disabled ? registerRecoverableForm(recoveryKey, form) : undefined;
  }, [recoveryKey, disabled, form]);

  function closeRecovery(restore: boolean) {
    if (restore && recovered) {
      for (const [name, value] of Object.entries(recovered)) {
        if (!evaluate(value, form.state.values[name])) form.setFieldValue(name, value);
      }
    }
    if (recoveryKey) clearFormRecovery(recoveryKey);
    setRecovered(undefined);
  }

  const isSaved = () => !!saving?.isSaved(form.state.values);
  const hasUnsavedChanges = () => !disabled && form.state.isDirty && !isSaved();

  // While the next page loads, the address is already its own but this form is still shown: Back is not leaving it.
  const isLeaving = (next: { pathname: string; search: unknown }) => {
    const shown = router.state.resolvedLocation;
    return shown?.pathname !== next.pathname || JSON.stringify(shown.search) !== JSON.stringify(next.search);
  };

  const blocker = useBlocker({
    shouldBlockFn: ({ next }) => hasUnsavedChanges() && isLeaving(next),
    enableBeforeUnload: hasUnsavedChanges,
    disabled,
    withResolver: true,
  });

  return (
    <>
      <Modal title="Odzyskane zmiany" isOpen={!!recovered} onClose={() => {}} dismissible={false}>
        <div className="space-y-4">
          <p>
            Sesja zakończyła się, zanim formularz został zapisany. Możesz przywrócić niezapisane zmiany i zapisać je
            ponownie albo je odrzucić.
          </p>
          <div className="flex flex-wrap justify-end gap-4">
            <Button variant="dangerOutline" onClick={() => closeRecovery(false)}>
              Odrzuć zmiany
            </Button>
            <Button onClick={() => closeRecovery(true)}>Przywróć zmiany</Button>
          </div>
        </div>
      </Modal>
      <Modal title="Niezapisane zmiany" isOpen={blocker.status === 'blocked'} onClose={() => blocker.reset?.()}>
        <div className="space-y-4">
          <p>Formularz zawiera niezapisane zmiany. Jeśli opuścisz stronę, zostaną utracone.</p>
          <div className="flex flex-wrap justify-end gap-4">
            <Button variant="primaryOutline" onClick={() => blocker.reset?.()}>
              Zostań na stronie
            </Button>
            <Button variant="danger" onClick={() => blocker.proceed?.()}>
              Opuść bez zapisywania
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
