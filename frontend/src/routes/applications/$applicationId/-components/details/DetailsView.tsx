import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { ApiError, getErrorMessage } from '@/api/errors';
import { toast } from '@/components/shared/layout/toast';
import { getGetApplicationQueryKey, useUpdateApplicationDecision } from '@/api/generated/endpoints/applications.gen';
import { ConfirmationModal } from '@/features/confirmation/ConfirmationModal';
import { useApplication } from '@/features/applications/hooks/useApplicationDetails';

import { ActionsSection } from './ActionsSection';
import { ContractsSection } from './ContractsSection';
import { EffectPointsSection } from './EffectPointsSection';
import { InformationSection } from './InformationSection';
import { MembersSection } from './MembersSection';
import { PublicationsSection } from './PublicationsSection';
import { ResearchTasksSection } from './ResearchTasksSection';
import { SPUBTasksSection } from './SPUBTasksSection';

export function DetailsView() {
  const application = useApplication();
  const queryClient = useQueryClient();
  const [isRejecting, setIsRejecting] = useState(false);
  const decisionMutation = useUpdateApplicationDecision({
    mutation: {
      onError: async (error: unknown) => {
        toast.error(getErrorMessage(error, 'Operacja nie powiodła się'));
        if (error instanceof ApiError && error.status === 409) {
          await queryClient.invalidateQueries({ queryKey: getGetApplicationQueryKey(application.id) });
        }
      },
    },
  });

  function acceptApplication() {
    decisionMutation.mutate(
      { applicationId: application.id, data: { accept: true, revision: application.revision } },
      {
        onSuccess: () => {
          toast.success('Zgłoszenie zostało zaakceptowane');
        },
      }
    );
  }

  function rejectApplication() {
    decisionMutation.mutate(
      { applicationId: application.id, data: { accept: false, revision: application.revision } },
      {
        onSuccess: () => {
          toast.success('Zgłoszenie zostało odrzucone');
        },
        onSettled: () => setIsRejecting(false),
      }
    );
  }

  return (
    <>
      <InformationSection />
      <ResearchTasksSection />
      <EffectPointsSection />
      <ContractsSection />
      <MembersSection />
      <PublicationsSection />
      <SPUBTasksSection />
      <ActionsSection
        onAccept={acceptApplication}
        onReject={() => setIsRejecting(true)}
        disabled={decisionMutation.isPending}
      />
      <ConfirmationModal
        title={`Czy na pewno chcesz odrzucić zgłoszenie nr ${application.number}?`}
        confirmLabel={`Odrzuć zgłoszenie nr ${application.number}`}
        isOpen={isRejecting}
        isPending={decisionMutation.isPending}
        onConfirm={rejectApplication}
        onClose={() => setIsRejecting(false)}
      >
        Po odrzuceniu wymagane będzie ponowne złożenie zgłoszenia.
      </ConfirmationModal>
    </>
  );
}
