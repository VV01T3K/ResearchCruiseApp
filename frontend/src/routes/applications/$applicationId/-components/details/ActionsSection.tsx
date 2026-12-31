import { isInRole, useCurrentUser } from '@/integrations/tanstack/query/auth';
import { SupervisorEmailCorrection } from '@/features/applications/components/SupervisorEmailCorrection';

import { FloatingActionsSection } from '@/components/shared/FloatingActionsSection';
import { Guard } from '@/components/shared/Guard';
import { Role } from '@/integrations/auth/types';
import { AcceptButton } from './actions/AcceptButton';
import { RejectButton } from './actions/RejectButton';
import { ResendInvitationButton } from './actions/ResendInvitationButton';
import { useApplication } from '@/features/applications/hooks/useApplicationDetails';
import { CruiseApplicationStatus } from '@/api/generated/schemas';

type Props = {
  onAccept: () => void;
  onReject: () => void;
  disabled: boolean;
};
export function ActionsSection({ onAccept, onReject, disabled }: Props) {
  const application = useApplication();
  const user = useCurrentUser();

  switch (application.status) {
    case CruiseApplicationStatus.enum.waitingForSupervisor: {
      const manager = application.mainManager.id === user?.id;
      const office = isInRole(user, [Role.Administrator, Role.ShipOwner]);
      if (!manager && !office) return null;
      return (
        <FloatingActionsSection>
          {manager && <SupervisorEmailCorrection applicationId={application.id} />}
          {office && (
            <>
              <ResendInvitationButton applicationId={application.id} />
              <RejectButton onReject={onReject} disabled={disabled} />
            </>
          )}
        </FloatingActionsSection>
      );
    }
    case CruiseApplicationStatus.enum.acceptedBySupervisor:
      return (
        <Guard allowedRoles={[Role.Administrator, Role.ShipOwner]}>
          <FloatingActionsSection>
            <RejectButton onReject={onReject} disabled={disabled} />
            <AcceptButton onAccept={onAccept} disabled={disabled} />
          </FloatingActionsSection>
        </Guard>
      );
    default:
      return null;
  }
}
