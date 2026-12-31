import { createFileRoute } from '@tanstack/react-router';
import React from 'react';
import { z } from 'zod';
import {
  useGetApplicationSupervisorReviewSuspense,
  useUpdateApplicationSupervisorReviewDecision,
} from '@/api/generated/endpoints/applications.gen';
import { getErrorMessage } from '@/api/errors';
import { Layout } from '@/components/shared/Layout';
import { ConfirmationModal } from '@/features/confirmation/ConfirmationModal';
import { ResultPanel } from '@/features/auth/components/ResultPanel';
import { SupervisorView } from '@/features/applications/components/formA/SupervisorView';
import { mapFormAToValues } from '@/features/applications/schemas/formA.schema';
import { useAppForm } from '@/integrations/tanstack/form/hook';

export const Route = createFileRoute('/cruise-approval')({
  component: SupervisorViewPage,
  validateSearch: z
    .object({
      cruiseApplicationId: z.guid(),
      supervisorCode: z.string(),
    })
    .catch({
      cruiseApplicationId: '',
      supervisorCode: '',
    }),
});

function SupervisorViewPage() {
  const { cruiseApplicationId, supervisorCode } = Route.useSearch();
  const supervisorReview = useGetApplicationSupervisorReviewSuspense(
    cruiseApplicationId,
    { code: supervisorCode },
    {
      query: {
        select: (value) => {
          return { ...value, form: mapFormAToValues(value.form), initValues: value.initValues };
        },
      },
    }
  );
  const answerMutation = useUpdateApplicationSupervisorReviewDecision({
    mutation: { meta: { handlesError: true, invalidates: false } },
  });
  const [accept, setAccept] = React.useState(true);
  const [isConfirming, setIsConfirming] = React.useState(false);
  const [isSending, setIsSending] = React.useState(false);
  const { number } = supervisorReview.data;

  const form = useAppForm({
    defaultValues: supervisorReview.data.form,
  });

  function openConfirmation(value: boolean) {
    answerMutation.reset();
    setAccept(value);
    setIsConfirming(true);
  }

  if (answerMutation.isSuccess) {
    return (
      <Layout title="Formularz A" variant="narrow" disableBackButton>
        <ResultPanel
          variant={accept ? 'success' : 'danger'}
          title={`Zgłoszenie nr ${number} zostało ${accept ? 'zaakceptowane' : 'odrzucone'}`}
        >
          Dziękujemy za odpowiedź. Możesz zamknąć tę stronę.
        </ResultPanel>
      </Layout>
    );
  }

  return (
    <form.AppForm>
      <SupervisorView
        number={number}
        formInitValues={supervisorReview.data.initValues}
        handleAcceptForm={() => openConfirmation(true)}
        handleDenyForm={() => openConfirmation(false)}
      />
      <ConfirmationModal
        title={`Czy na pewno chcesz ${accept ? 'zaakceptować' : 'odrzucić'} zgłoszenie nr ${number}?`}
        confirmLabel={`${accept ? 'Zaakceptuj' : 'Odrzuć'} zgłoszenie nr ${number}`}
        confirmVariant={accept ? 'primary' : 'danger'}
        isOpen={isConfirming}
        isPending={isSending}
        onConfirm={() => {
          setIsSending(true);
          answerMutation.mutate(
            { applicationId: cruiseApplicationId, data: { accept, code: supervisorCode } },
            { onError: () => setIsSending(false) }
          );
        }}
        onClose={() => setIsConfirming(false)}
      >
        Decyzji nie będzie można później zmienić.
        {answerMutation.isError && (
          <p role="alert" className="mt-4 text-danger">
            {getErrorMessage(answerMutation.error, 'Nie udało się zapisać decyzji')}
          </p>
        )}
      </ConfirmationModal>
    </form.AppForm>
  );
}
