import { PencilSimpleIcon } from '@phosphor-icons/react';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { z } from 'zod';

import { ApiError, getErrorMessage } from '@/api/errors';
import {
  getGetApplicationQueryKey,
  getGetApplicationFormASuspenseQueryOptions,
  useUpdateApplicationSupervisorEmail,
} from '@/api/generated/endpoints/applications.gen';
import { Alert } from '@/components/shared/Alert';
import { Button } from '@/components/shared/Button';
import { Modal } from '@/components/shared/Modal';
import { toast } from '@/components/shared/layout/toast';
import { supervisorEmailSchema } from '@/features/applications/schemas/formA.schema';
import { trackFormSubmit } from '@/integrations/sentry/client';
import { setServerFormErrors } from '@/integrations/tanstack/form/errors';
import { useAppForm } from '@/integrations/tanstack/form/hook';
import { formValidationLogic } from '@/integrations/tanstack/form/validation';

export function SupervisorEmailCorrection({ applicationId }: { applicationId: string }) {
  const [original, setOriginal] = useState<{ email: string; revision: string | null }>();
  const [loading, setLoading] = useState(false);
  const queryClient = useQueryClient();
  const { mutateAsync } = useUpdateApplicationSupervisorEmail({ mutation: { meta: { handlesError: true } } });
  const form = useAppForm({
    defaultValues: { supervisorEmail: original?.email ?? '' },
    validationLogic: formValidationLogic,
    validators: { onDynamic: z.object({ supervisorEmail: supervisorEmailSchema }) },
    onSubmit: async ({ value, formApi }) => {
      trackFormSubmit('supervisor-email', 'valid', formApi.state);
      if (value.supervisorEmail === original!.email) {
        setOriginal(undefined);
        return;
      }
      try {
        await mutateAsync({
          applicationId,
          data: { supervisorEmail: value.supervisorEmail, revision: original!.revision },
        });
      } catch (error) {
        setServerFormErrors(formApi, error);
        toast.error(
          error instanceof ApiError && error.status === 409
            ? 'Zgłoszenie zmieniło się w trakcie edycji. Nie zapisano adresu e-mail. Sprawdź aktualne dane zgłoszenia.'
            : getErrorMessage(error, 'Nie udało się zmienić adresu e-mail przełożonego.')
        );
        if (error instanceof ApiError && (error.status === 403 || error.status === 409)) {
          setOriginal(undefined);
          await queryClient.invalidateQueries({ queryKey: getGetApplicationQueryKey(applicationId) });
        }
        return;
      }
      setOriginal(undefined);
      toast.success('Adres e-mail przełożonego został zmieniony. Wysłaliśmy na niego nową prośbę o opinię.');
    },
    onSubmitInvalid: ({ formApi }) => trackFormSubmit('supervisor-email', 'invalid', formApi.state),
  });

  async function open() {
    setLoading(true);
    try {
      const fields = await queryClient.query(getGetApplicationFormASuspenseQueryOptions(applicationId));
      const email = fields.supervisorEmail ?? '';
      form.reset({ supervisorEmail: email });
      setOriginal({ email, revision: fields.revision ?? null });
    } catch (error) {
      toast.error(getErrorMessage(error, 'Nie udało się pobrać adresu e-mail przełożonego.'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <Button variant="primaryOutline" onClick={() => void open()} loading={loading}>
        <PencilSimpleIcon className="h-4 w-4" />
        Popraw adres e-mail przełożonego
      </Button>
      <Modal title="Popraw adres e-mail przełożonego" isOpen={!!original} onClose={() => setOriginal(undefined)}>
        <form
          noValidate
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            void form.handleSubmit();
          }}
        >
          <Alert variant="warning">
            <span className="text-sm">
              Użytkownik odpowiada za podanie prawidłowego adresu e-mail przełożonego, a w przypadku fałszywych danych
              zgłoszenie może zostać odrzucone.
            </span>
          </Alert>
          <p className="text-sm">
            Po zapisaniu wyślemy na nowy adres prośbę o opinię. Link wysłany wcześniej przestanie działać. Pozostałe
            dane zgłoszenia nie zmienią się.
          </p>
          <form.AppField name="supervisorEmail">
            {(field) => (
              <field.TextField
                label="Adres e-mail przełożonego"
                showRequiredAsterisk
                placeholder="Wprowadź adres e-mail przełożonego"
                type="email"
                autoFocus
              />
            )}
          </form.AppField>
          <form.AppForm>
            <form.FormErrors />
          </form.AppForm>
          <div className="flex justify-center">
            <form.Subscribe selector={(state) => state.isSubmitting}>
              {(isSubmitting) => (
                <Button type="submit" loading={isSubmitting}>
                  Zapisz i wyślij
                </Button>
              )}
            </form.Subscribe>
          </div>
        </form>
      </Modal>
    </>
  );
}
