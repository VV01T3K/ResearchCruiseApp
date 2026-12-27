import { TrashIcon, UserCheckIcon, UserMinusIcon, WarningIcon } from '@phosphor-icons/react';
import { useQueryClient } from '@tanstack/react-query';
import React from 'react';

import { Alert } from '@/components/shared/Alert';
import { Button } from '@/components/shared/Button';
import { toast } from '@/components/shared/layout/toast';
import { Role } from '@/integrations/auth/types';
import { useCurrentUser } from '@/integrations/tanstack/query/auth';
import { plural } from '@/lib/plural';
import type { UserResponse } from '@/api/generated/schemas';
import { getGetApplicationsQueryKey } from '@/api/generated/endpoints/applications.gen';
import { getGetCruisesQueryKey } from '@/api/generated/endpoints/cruises.gen';
import {
  getGetAvailableCruiseManagersQueryKey,
  getGetCurrentUserQueryKey,
  getGetUsersQueryKey,
  useAcceptUser,
  useDeactivateUser,
  useDeleteUser,
} from '@/api/generated/endpoints/users.gen';
import { getProblemDetail } from '@/api/errors';
import { AssignmentsWarning, findActiveAssignments, type UserAssignments } from './AssignmentsWarning';

type Props = {
  selectedUsers: UserResponse[];
  allUsers: UserResponse[];

  allowToRemoveUsers: boolean;

  close: () => void;
};
export function GroupActionsSection({ selectedUsers, allUsers, allowToRemoveUsers, close }: Props) {
  const queryClient = useQueryClient();
  const currentUser = useCurrentUser();
  const includesOwnAccount = selectedUsers.some((user) => user.id === currentUser?.id);
  const [deletionConfirmed, setDeletionConfirmed] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | undefined>(undefined);
  const [assignmentWarning, setAssignmentWarning] = React.useState<UserAssignments[] | null>();
  const [isRefreshing, setIsRefreshing] = React.useState(false);

  function invalidateAfterBatch(affectedUserIds: string[]) {
    setIsRefreshing(true);
    void queryClient.invalidateQueries({ queryKey: getGetAvailableCruiseManagersQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getGetApplicationsQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getGetCruisesQueryKey() });
    if (currentUser && affectedUserIds.includes(currentUser.id)) {
      void queryClient.invalidateQueries({ queryKey: getGetCurrentUserQueryKey(), exact: true });
    }
    return queryClient.invalidateQueries({ queryKey: getGetUsersQueryKey(), exact: true });
  }

  const deleteUserMutation = useDeleteUser({
    mutation: {
      meta: { invalidates: false },
      onError: (error) => setSubmitError(getProblemDetail(error, 'Wystąpił błąd podczas usuwania użytkownika')),
    },
  });
  const acceptUserMutation = useAcceptUser({
    mutation: {
      meta: { invalidates: false },
      onError: (error) => setSubmitError(getProblemDetail(error, 'Wystąpił błąd podczas akceptacji użytkownika')),
    },
  });
  const unAcceptUserMutation = useDeactivateUser({
    mutation: {
      meta: { invalidates: false },
      onError: (error) =>
        setSubmitError(getProblemDetail(error, 'Wystąpił błąd podczas cofania akceptacji użytkownika')),
    },
  });

  async function handleDeleteSelectedUsers() {
    if (!deletionConfirmed) {
      setDeletionConfirmed(true);
      return;
    }

    if (selectedUsers.length === 0) return;

    if (selectedUsers.some((user) => user.roles.includes(Role.Administrator))) {
      const selectedIds = new Set(selectedUsers.map((u) => u.id));
      const remainingAdmins = allUsers.filter((u) => !selectedIds.has(u.id) && u.roles.includes(Role.Administrator));
      if (remainingAdmins.length === 0) {
        toast.error('Po usunięciu zaznaczonych użytkowników musi istnieć co najmniej jeden admin');
        setDeletionConfirmed(false);
        return;
      }
    }

    const promises = selectedUsers.map((user) => deleteUserMutation.mutateAsync({ userId: user.id }));
    const results = await Promise.allSettled(promises);
    const failedCount = results.filter((result) => result.status === 'rejected').length;

    if (failedCount < selectedUsers.length) {
      await invalidateAfterBatch(selectedUsers.map((user) => user.id));
    }

    if (failedCount === 0) {
      toast.success('Pomyślnie usunięto wszystkich wybranych użytkowników');
    } else if (failedCount === selectedUsers.length) {
      toast.error('Nie udało się usunąć żadnego z użytkowników');
    } else {
      toast.error(
        `Usunięto część osób. Błąd przy ${failedCount} ${plural(failedCount, 'użytkowniku', 'użytkownikach', 'użytkownikach')}`
      );
    }
    close();
  }

  async function handleAcceptSelectedUsers() {
    const usersToAccept = selectedUsers.filter((user) => !user.accepted);
    if (usersToAccept.length === 0) {
      toast.success('Wszyscy zaznaczeni użytkownicy są już zaakceptowani');
      return;
    }

    const promises = usersToAccept.map((user) => acceptUserMutation.mutateAsync({ userId: user.id }));
    const results = await Promise.allSettled(promises);
    const failedCount = results.filter((result) => result.status === 'rejected').length;

    if (failedCount < usersToAccept.length) {
      await invalidateAfterBatch(usersToAccept.map((user) => user.id));
    }

    if (failedCount === 0) {
      toast.success('Pomyślnie zaakceptowano wszystkich wybranych użytkowników');
    } else {
      toast.error(
        `Nie udało się zaakceptować ${failedCount} ${plural(failedCount, 'użytkownika', 'użytkowników', 'użytkowników')}`
      );
    }
    close();
  }

  async function handleUnAcceptSelectedUsers() {
    const usersToUnAccept = selectedUsers.filter((user) => user.accepted);
    if (usersToUnAccept.length === 0) {
      toast.success('Wszyscy zaznaczeni użytkownicy są już niezaakceptowani');
      return;
    }

    if (assignmentWarning === undefined) {
      const items = await findActiveAssignments(usersToUnAccept);
      if (items?.length !== 0) {
        setAssignmentWarning(items);
        return;
      }
    }

    const promises = usersToUnAccept.map((user) => unAcceptUserMutation.mutateAsync({ userId: user.id }));
    const results = await Promise.allSettled(promises);
    const failedCount = results.filter((result) => result.status === 'rejected').length;

    if (failedCount < usersToUnAccept.length) {
      await invalidateAfterBatch(usersToUnAccept.map((user) => user.id));
    }

    if (failedCount === 0) {
      toast.success('Pomyślnie usunięto akceptację wszystkich wybranych użytkowników');
    } else {
      toast.error(
        `Nie udało się usunąć akceptacji ${failedCount} ${plural(failedCount, 'użytkownika', 'użytkowników', 'użytkowników')}`
      );
    }
    close();
  }

  return (
    <div>
      {submitError && (
        <div>
          <Alert variant="danger" onClose={() => setSubmitError(undefined)}>
            {submitError}
          </Alert>
        </div>
      )}

      {allowToRemoveUsers && (
        <Button
          type="button"
          variant={deletionConfirmed ? 'dangerOutline' : 'danger'}
          className="w-full"
          disabled={isRefreshing || deleteUserMutation.isPending || !!submitError || includesOwnAccount}
          onClick={() => void handleDeleteSelectedUsers()}
        >
          {deletionConfirmed ? (
            <div
              key="confirm"
              className="flex items-center gap-4 transition-opacity duration-200 ease-out starting:opacity-0"
            >
              <WarningIcon className="h-4 w-4" />
              <span>Na pewno?</span>
            </div>
          ) : (
            <div className="flex items-center gap-4">
              <TrashIcon className="h-4 w-4" />
              <span>Usuń zaznaczonych użytkowników</span>
            </div>
          )}
        </Button>
      )}

      <div className="mt-4">
        <Button
          variant="success"
          className="mt-4 w-full"
          disabled={isRefreshing || acceptUserMutation.isPending || !!submitError}
          onClick={() => void handleAcceptSelectedUsers()}
        >
          <div className="flex items-center gap-4">
            <UserCheckIcon className="h-4 w-4" />
            <span>Akceptuj zaznaczonych użytkowników</span>
          </div>
        </Button>
        {assignmentWarning !== undefined && (
          <div className="mt-4">
            <AssignmentsWarning items={assignmentWarning} action="deactivate" group />
          </div>
        )}
        <Button
          variant="danger"
          className="mt-4 w-full"
          disabled={isRefreshing || unAcceptUserMutation.isPending || !!submitError || includesOwnAccount}
          onClick={() => void handleUnAcceptSelectedUsers()}
        >
          {assignmentWarning !== undefined ? (
            <div className="flex items-center gap-4">
              <WarningIcon className="h-4 w-4" />
              <span>Usuń akceptację mimo to</span>
            </div>
          ) : (
            <div className="flex items-center gap-4">
              <UserMinusIcon className="h-4 w-4" />
              <span>Usuń akceptację zaznaczonych użytkowników</span>
            </div>
          )}
        </Button>
      </div>
      {includesOwnAccount && (
        <p className="mt-2 text-center text-sm text-muted-foreground">
          {allowToRemoveUsers
            ? 'Nie możesz usunąć własnego konta ani cofnąć jego akceptacji. Odznacz je, aby zmienić pozostałych.'
            : 'Nie możesz cofnąć akceptacji własnego konta. Odznacz je, aby zmienić pozostałych.'}
        </p>
      )}
    </div>
  );
}
