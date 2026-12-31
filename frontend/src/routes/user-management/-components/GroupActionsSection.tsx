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
import { useAcceptUser, useDeactivateUser, useDeleteUser } from '@/api/generated/endpoints/users.gen';
import { getProblemDetail } from '@/api/errors';
import { refreshQueries } from '@/integrations/tanstack/query/root-provider';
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
  const [submitError, setSubmitError] = React.useState<string | undefined>(undefined);
  const [assignmentWarning, setAssignmentWarning] = React.useState<{
    action: 'deactivate' | 'delete';
    items: UserAssignments[] | null;
  }>();
  const [isSaving, setIsSaving] = React.useState(false);
  const deletionConfirmed = assignmentWarning?.action === 'delete';

  const mutation = { meta: { invalidates: false, handlesError: true } };
  const deleteUserMutation = useDeleteUser({ mutation });
  const acceptUserMutation = useAcceptUser({ mutation });
  const unAcceptUserMutation = useDeactivateUser({ mutation });

  function showError(message: string) {
    setAssignmentWarning(undefined);
    setSubmitError(message);
  }

  async function warnAboutAssignments(action: 'deactivate' | 'delete', users: UserResponse[]) {
    setIsSaving(true);
    const items = await findActiveAssignments(users);
    setIsSaving(false);
    setAssignmentWarning(action === 'delete' || items?.length !== 0 ? { action, items } : undefined);
    return items;
  }

  async function changeUsers(
    users: UserResponse[],
    change: (variables: { userId: string }) => Promise<unknown>,
    messages: { success: string; failure: string }
  ) {
    setIsSaving(true);
    const results = await Promise.allSettled(users.map((user) => change({ userId: user.id })));
    const failures = results.filter((result) => result.status === 'rejected');

    if (failures.length > 0) {
      const reasons = failures.map(({ reason }) => getProblemDetail(reason, 'Nieznany błąd. Spróbuj ponownie.'));
      const failed = `${failures.length} ${plural(failures.length, 'użytkownika', 'użytkowników', 'użytkowników')}`;
      showError([`${messages.failure} ${failed}:`, ...new Set(reasons)].join('\n'));
    }

    if (failures.length < users.length) {
      await refreshQueries(
        queryClient,
        users.some((user) => user.id === currentUser?.id)
      );
    }

    if (failures.length === 0) {
      toast.success(messages.success);
      close();
      return;
    }

    setIsSaving(false);
  }

  async function handleDeleteSelectedUsers() {
    if (!deletionConfirmed) {
      await warnAboutAssignments('delete', selectedUsers);
      return;
    }

    if (selectedUsers.some((user) => user.roles.includes(Role.Administrator))) {
      const selectedIds = new Set(selectedUsers.map((u) => u.id));
      const remainingAdmins = allUsers.filter((u) => !selectedIds.has(u.id) && u.roles.includes(Role.Administrator));
      if (remainingAdmins.length === 0) {
        showError('Po usunięciu zaznaczonych użytkowników musi istnieć co najmniej jeden admin');
        return;
      }
    }

    await changeUsers(selectedUsers, deleteUserMutation.mutateAsync, {
      success: 'Pomyślnie usunięto wszystkich wybranych użytkowników',
      failure: 'Nie usunięto',
    });
  }

  async function handleAcceptSelectedUsers() {
    const usersToAccept = selectedUsers.filter((user) => !user.accepted);
    if (usersToAccept.length === 0) {
      toast.success('Wszyscy zaznaczeni użytkownicy są już zaakceptowani');
      return;
    }

    await changeUsers(usersToAccept, acceptUserMutation.mutateAsync, {
      success: 'Pomyślnie zaakceptowano wszystkich wybranych użytkowników',
      failure: 'Nie zaakceptowano',
    });
  }

  async function handleUnAcceptSelectedUsers() {
    const usersToUnAccept = selectedUsers.filter((user) => user.accepted);
    if (usersToUnAccept.length === 0) {
      toast.success('Wszyscy zaznaczeni użytkownicy są już niezaakceptowani');
      return;
    }

    if (assignmentWarning?.action !== 'deactivate') {
      const items = await warnAboutAssignments('deactivate', usersToUnAccept);
      if (items?.length !== 0) return;
    }

    await changeUsers(usersToUnAccept, unAcceptUserMutation.mutateAsync, {
      success: 'Pomyślnie usunięto akceptację wszystkich wybranych użytkowników',
      failure: 'Nie cofnięto akceptacji',
    });
  }

  return (
    <div>
      {submitError && (
        <div className="mb-4">
          <Alert variant="danger" onClose={() => setSubmitError(undefined)}>
            <span className="whitespace-pre-line">{submitError}</span>
          </Alert>
        </div>
      )}

      {deletionConfirmed && assignmentWarning.items?.length !== 0 && (
        <div className="mb-4">
          <AssignmentsWarning items={assignmentWarning.items} action="delete" group />
        </div>
      )}
      {allowToRemoveUsers && (
        <Button
          type="button"
          variant={deletionConfirmed ? 'dangerOutline' : 'danger'}
          className="w-full"
          disabled={isSaving || !!submitError || selectedUsers.length === 0 || includesOwnAccount}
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
          disabled={isSaving || !!submitError || selectedUsers.length === 0}
          onClick={() => void handleAcceptSelectedUsers()}
        >
          <div className="flex items-center gap-4">
            <UserCheckIcon className="h-4 w-4" />
            <span>Akceptuj zaznaczonych użytkowników</span>
          </div>
        </Button>
        {assignmentWarning?.action === 'deactivate' && (
          <div className="mt-4">
            <AssignmentsWarning items={assignmentWarning.items} action="deactivate" group />
          </div>
        )}
        <Button
          variant="danger"
          className="mt-4 w-full"
          disabled={isSaving || !!submitError || selectedUsers.length === 0 || includesOwnAccount}
          onClick={() => void handleUnAcceptSelectedUsers()}
        >
          {assignmentWarning?.action === 'deactivate' ? (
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
