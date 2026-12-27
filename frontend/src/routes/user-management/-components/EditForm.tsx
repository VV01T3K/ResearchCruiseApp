import { Collapsible } from '@base-ui/react/collapsible';
import { useQueryClient } from '@tanstack/react-query';
import type { CreateUserRequest, UpdateUserRequest, UserResponse } from '@/api/generated/schemas';
import { useAppForm } from '@/integrations/tanstack/form/hook';
import { formValidationLogic, selectCanSubmit } from '@/integrations/tanstack/form/validation';
import {
  EnvelopeSimpleIcon,
  FloppyDiskIcon,
  TrashIcon,
  UserCheckIcon,
  UserMinusIcon,
  UserPlusIcon,
  WarningIcon,
} from '@phosphor-icons/react';
import React from 'react';
import { z } from 'zod';

import { Alert } from '@/components/shared/Alert';
import { Avatar } from '@/components/shared/Avatar';
import { Badge } from '@/components/shared/Badge';
import { Button } from '@/components/shared/Button';
import { toast } from '@/components/shared/layout/toast';
import { trackFormSubmit } from '@/integrations/sentry/client';
import { navigateToFirstError } from '@/integrations/tanstack/form/errors';
import { getRoleLabel, Role } from '@/integrations/auth/types';
import { useCurrentUser } from '@/integrations/tanstack/query/auth';
import { getGetApplicationsQueryKey } from '@/api/generated/endpoints/applications.gen';
import { getGetCruisesQueryKey } from '@/api/generated/endpoints/cruises.gen';
import {
  getGetAvailableCruiseManagersQueryKey,
  getGetCurrentUserQueryKey,
  getGetUsersQueryKey,
  useAcceptUser,
  useCreateUser,
  useDeactivateUser,
  useDeleteUser,
  useReplaceUserRole,
  useUpdateUser,
} from '@/api/generated/endpoints/users.gen';
import { useRequestPasswordReset } from '@/api/generated/endpoints/auth.gen';
import { getProblemDetail } from '@/api/errors';
import { AssignmentsWarning, findActiveAssignments, type UserAssignments } from './AssignmentsWarning';

const editingRoles: string[] = [Role.Administrator, Role.ShipOwner, Role.CruiseManager];

type Props = {
  user?: UserResponse;
  allUsers: UserResponse[];

  allowedRoles: Role[];
  allowToRemoveUsers: boolean;

  close: () => void;
};
export function EditForm({ user, allUsers, allowedRoles, allowToRemoveUsers, close }: Props) {
  const editMode = !!user;
  const queryClient = useQueryClient();
  const currentUser = useCurrentUser();
  const isOwnAccount = editMode && user.id === currentUser?.id;
  const savedProfile = React.useRef<UpdateUserRequest | undefined>(user);
  const [submitError, setSubmitError] = React.useState<string | undefined>(undefined);
  const [deletionConfirmed, setDeletionConfirmed] = React.useState(false);
  const [assignmentWarning, setAssignmentWarning] = React.useState<{
    action: 'role' | 'deactivate';
    items: UserAssignments[] | null;
  }>();

  const validationSchema = React.useMemo(() => {
    const existingEmails = new Set(
      allUsers.filter((u) => !editMode || u.id !== user?.id).map((u) => u.email.toLowerCase())
    );
    const allowedRoleSet = new Set(allowedRoles);

    return z
      .object({
        email: z.email('Niepoprawny adres email'),
        firstName: z.string().nonempty('Imię nie może być puste'),
        lastName: z.string().nonempty('Nazwisko nie może być puste'),
        role: z.enum(Role, { error: 'Rola nie może być pusta' }),
      })
      .superRefine(({ email }, ctx) => {
        if (existingEmails.has(email.toLowerCase())) {
          return ctx.addIssue({
            code: 'custom',
            message: 'Użytkownik o podanym adresie e-mail już istnieje',
            path: ['email'],
          });
        }
      })
      .superRefine(({ role }, ctx) => {
        if (!allowedRoleSet.has(role)) {
          return ctx.addIssue({
            code: 'custom',
            message: 'Nie masz uprawnień do nadania wybranej roli',
            path: ['role'],
          });
        }
      });
  }, [allUsers, allowedRoles, editMode, user?.id]);

  const [passwordResetSent, setPasswordResetSent] = React.useState(false);

  const sharedUserInvalidationKeys = [
    getGetUsersQueryKey(),
    getGetAvailableCruiseManagersQueryKey(),
    getGetApplicationsQueryKey(),
    getGetCruisesQueryKey(),
  ] as const;

  const userMutationInvalidationKeys = isOwnAccount
    ? [...sharedUserInvalidationKeys, getGetCurrentUserQueryKey()]
    : [...sharedUserInvalidationKeys];

  function invalidateUserQueries() {
    void queryClient.invalidateQueries({ queryKey: getGetAvailableCruiseManagersQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getGetApplicationsQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getGetCruisesQueryKey() });
    if (isOwnAccount) {
      void queryClient.invalidateQueries({ queryKey: getGetCurrentUserQueryKey(), exact: true });
    }
    return queryClient.invalidateQueries({ queryKey: getGetUsersQueryKey(), exact: true });
  }

  const addNewUserMutation = useCreateUser({
    mutation: {
      meta: { invalidates: sharedUserInvalidationKeys },
      onError: (error) => setSubmitError(getProblemDetail(error, 'Wystąpił błąd podczas dodawania użytkownika')),
    },
  });
  const updateUserMutation = useUpdateUser({
    mutation: {
      meta: { invalidates: false },
      onError: (error) => setSubmitError(getProblemDetail(error, 'Wystąpił błąd podczas aktualizacji użytkownika')),
    },
  });
  const replaceUserRoleMutation = useReplaceUserRole({
    mutation: {
      meta: { invalidates: false },
      onError: (error) => setSubmitError(getProblemDetail(error, 'Wystąpił błąd podczas zmiany roli użytkownika')),
    },
  });
  const deleteUserMutation = useDeleteUser({
    mutation: {
      meta: { invalidates: sharedUserInvalidationKeys },
      onError: (error) => setSubmitError(getProblemDetail(error, 'Wystąpił błąd podczas usuwania użytkownika')),
    },
  });
  const acceptUserMutation = useAcceptUser({
    mutation: {
      meta: { invalidates: userMutationInvalidationKeys },
      onError: (error) => setSubmitError(getProblemDetail(error, 'Wystąpił błąd podczas akceptacji użytkownika')),
    },
  });
  const unAcceptUserMutation = useDeactivateUser({
    mutation: {
      meta: { invalidates: userMutationInvalidationKeys },
      onError: (error) =>
        setSubmitError(getProblemDetail(error, 'Wystąpił błąd podczas cofania akceptacji użytkownika')),
    },
  });
  const initiatePasswordResetMutation = useRequestPasswordReset({
    mutation: {
      meta: { invalidates: false },
      onError: (error) => setSubmitError(getProblemDetail(error, 'Wystąpił błąd podczas inicjowania zmiany hasła')),
    },
  });

  const form = useAppForm({
    defaultValues: {
      email: user?.email ?? '',
      firstName: user?.firstName ?? '',
      lastName: user?.lastName ?? '',
      role: user?.roles[0] ?? '',
    },
    validationLogic: formValidationLogic,
    validators: {
      onDynamic: validationSchema,
    },
    onSubmit: async ({ value, formApi }) => {
      trackFormSubmit(editMode ? 'edit-user' : 'add-user', 'valid', formApi.state);
      const profile = { email: value.email, firstName: value.firstName, lastName: value.lastName };

      if (editMode) {
        const saved = savedProfile.current ?? user;
        const profileChanged =
          saved.email !== value.email || saved.firstName !== value.firstName || saved.lastName !== value.lastName;
        const roleChanged = user.roles[0] !== value.role;

        if (!profileChanged && !roleChanged) {
          close();
          return;
        }

        const losesEditing = roleChanged && !editingRoles.includes(value.role);
        if (losesEditing && !(await confirmAssignments('role'))) {
          return;
        }

        const loading = toast.loading('Zapisywanie zmian...');
        let mutated = false;
        try {
          if (profileChanged) {
            await updateUserMutation.mutateAsync({
              userId: user.id,
              data: profile satisfies UpdateUserRequest,
            });
            savedProfile.current = profile;
            mutated = true;
          }
          if (roleChanged) {
            await replaceUserRoleMutation.mutateAsync({ userId: user.id, data: { roleName: value.role } });
            mutated = true;
          }
          await invalidateUserQueries();
          toast.dismiss(loading);
          close();
          toast.success('Zaktualizowano użytkownika');
        } catch (err) {
          if (mutated) void invalidateUserQueries();
          toast.dismiss(loading);
          console.error(err);
          toast.error('Nie udało się edytować użytkownika. Sprawdź, czy wszystkie pola są wypełnione poprawnie.');
        }
      } else {
        const loading = toast.loading('Dodawanie użytkownika...');
        try {
          await addNewUserMutation.mutateAsync({
            data: { ...profile, roles: [value.role] } satisfies CreateUserRequest,
          });
          toast.dismiss(loading);
          close();
          toast.success('Utworzono nowego użytkownika');
        } catch (err) {
          toast.dismiss(loading);
          console.error(err);
          toast.error('Nie udało się dodać użytkownika. Sprawdź, czy wszystkie pola są wypełnione poprawnie.');
        }
      }
    },
    onSubmitInvalid: ({ formApi }) => {
      trackFormSubmit(editMode ? 'edit-user' : 'add-user', 'invalid', formApi.state);
      navigateToFirstError();
    },
  });

  function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    e.stopPropagation();
    void form.handleSubmit();
  }

  async function confirmAssignments(action: 'role' | 'deactivate') {
    if (assignmentWarning?.action === action) {
      return true;
    }

    const items = await findActiveAssignments([user!]);
    if (items?.length === 0) {
      return true;
    }
    setAssignmentWarning({ action, items });
    return false;
  }

  async function handleUserDeletion() {
    if (!editMode) {
      throw new Error('This method should be called only for existing users');
    }

    if (!deletionConfirmed) {
      setDeletionConfirmed(true);
      return;
    }

    if (user.roles.includes(Role.Administrator)) {
      const remainingAdmins = allUsers.filter((u) => u.id !== user.id && u.roles.includes(Role.Administrator));
      if (remainingAdmins.length === 0) {
        toast.error('Musi istnieć co najmniej jeden admin');
        setDeletionConfirmed(false);
        return;
      }
    }

    const loading = toast.loading('Usuwanie użytkownika...');
    try {
      await deleteUserMutation.mutateAsync({ userId: user.id });
      toast.dismiss(loading);
      close();
      toast.success('Użytkownik został usunięty');
    } catch (err) {
      toast.dismiss(loading);
      console.error(err);
      toast.error('Nie udało się usunąć użytkownika');
    }
  }

  async function handleAccountAcceptanceToggle() {
    if (!editMode) {
      throw new Error('This method should be called only for existing users');
    }

    if (!user.accepted) {
      const loading = toast.loading('Akceptowanie konta użytkownika...');
      try {
        await acceptUserMutation.mutateAsync({ userId: user.id });
        toast.dismiss(loading);
        close();
        toast.success('Zaakceptowano konto użytkownika');
      } catch (err) {
        toast.dismiss(loading);
        console.error(err);
        toast.error('Nie udało się zaakceptować konta użytkownika');
      }
    } else {
      if (!(await confirmAssignments('deactivate'))) {
        return;
      }

      const loading = toast.loading('Cofanie akceptacji konta użytkownika...');
      try {
        await unAcceptUserMutation.mutateAsync({ userId: user.id });
        toast.dismiss(loading);
        close();
        toast.success('Cofnięto akceptację konta użytkownika');
      } catch (err) {
        toast.dismiss(loading);
        console.error(err);
        toast.error('Nie udało się cofnąć akceptacji konta użytkownika');
      }
    }
  }

  async function handleInitiatePasswordReset() {
    if (!editMode) {
      throw new Error('This method should be called only for existing users');
    }

    await initiatePasswordResetMutation
      .mutateAsync(
        { data: { email: user.email } },
        {
          onSuccess: () => {
            setPasswordResetSent(true);
          },
        }
      )
      .catch(() => {});
  }

  return (
    <form noValidate onSubmit={handleSubmit}>
      <div className="mb-4 flex min-h-14 flex-wrap items-center gap-x-8 gap-y-2">
        <form.Subscribe
          selector={(state) =>
            state.values.firstName || state.values.lastName ? `${state.values.firstName} ${state.values.lastName}` : ''
          }
        >
          {(fullName) =>
            fullName && (
              <span className="transition-opacity duration-200 ease-out starting:opacity-0">
                <Avatar fullName={fullName} />
              </span>
            )
          }
        </form.Subscribe>

        {editMode && (
          <div className="flex flex-wrap gap-x-6 gap-y-1">
            <span className="flex items-center gap-2">
              Stan Emaila:
              <Badge variant={user.emailConfirmed ? 'success' : 'danger'}>
                {user.emailConfirmed ? 'Zweryfikowany' : 'Niezweryfikowany'}
              </Badge>
            </span>
            <span className="flex items-center gap-2">
              Stan Konta:
              <Badge variant={user.accepted ? 'success' : 'danger'}>
                {user.accepted ? 'Zaakceptowane' : 'Niezaakceptowane'}
              </Badge>
            </span>
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <form.AppField name="firstName">{(field) => <field.TextField label="Imię" placeholder="Jan" />}</form.AppField>

        <form.AppField name="lastName">
          {(field) => <field.TextField label="Nazwisko" placeholder="Kowalski" />}
        </form.AppField>

        <form.AppField name="email">
          {(field) => <field.TextField label="Email" placeholder="jan.kowalski@example.com" type="email" />}
        </form.AppField>

        <form.AppField name="role" listeners={{ onChange: () => setAssignmentWarning(undefined) }}>
          {(field) => (
            <field.SelectField
              allOptions={Object.values(allowedRoles).map((role) => ({
                value: role,
                inlineLabel: getRoleLabel(role),
              }))}
              label="Rola"
              disabled={isOwnAccount}
              helper={
                isOwnAccount
                  ? 'Nie możesz zmienić własnej roli, cofnąć akceptacji ani usunąć własnego konta.'
                  : undefined
              }
            />
          )}
        </form.AppField>
      </div>

      <div className="mt-6 space-y-4">
        {submitError && (
          <Alert variant="danger" onClose={() => setSubmitError(undefined)}>
            {submitError}
          </Alert>
        )}

        <Collapsible.Root open={assignmentWarning?.action === 'role'}>
          <Collapsible.Panel className="h-(--collapsible-panel-height) overflow-hidden transition-[height,opacity] duration-200 ease-out data-[ending-style]:h-0 data-[ending-style]:opacity-0 data-[starting-style]:h-0 data-[starting-style]:opacity-0">
            {assignmentWarning?.action === 'role' && (
              <AssignmentsWarning items={assignmentWarning.items} action="role" />
            )}
          </Collapsible.Panel>
        </Collapsible.Root>

        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => (
            <div className="flex justify-end">
              <Button type="submit" disabled={isSubmitting}>
                {assignmentWarning?.action === 'role' ? (
                  <div className="flex items-center gap-4">
                    <WarningIcon className="h-4 w-4" />
                    <span>Zmień rolę mimo to</span>
                  </div>
                ) : editMode ? (
                  <div className="flex items-center gap-4">
                    <FloppyDiskIcon className="h-4 w-4" />
                    <span>Zapisz</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-4">
                    <UserPlusIcon className="h-4 w-4" />
                    <span>Dodaj</span>
                  </div>
                )}
              </Button>
            </div>
          )}
        </form.Subscribe>

        {editMode && (
          <div className="space-y-4 border-t border-border pt-4">
            <Collapsible.Root open={assignmentWarning?.action === 'deactivate'} className="contents">
              <Collapsible.Panel className="h-(--collapsible-panel-height) overflow-hidden transition-[height,opacity] duration-200 ease-out data-[ending-style]:h-0 data-[ending-style]:opacity-0 data-[starting-style]:h-0 data-[starting-style]:opacity-0">
                {assignmentWarning?.action === 'deactivate' && (
                  <div className="pb-4">
                    <AssignmentsWarning items={assignmentWarning.items} action="deactivate" />
                  </div>
                )}
              </Collapsible.Panel>
            </Collapsible.Root>
            <div className="flex flex-wrap gap-2">
              <Button
                variant={passwordResetSent ? 'success' : 'primaryOutline'}
                disabled={!!submitError || initiatePasswordResetMutation.isPending || passwordResetSent}
                onClick={() => void handleInitiatePasswordReset()}
              >
                {passwordResetSent ? (
                  <div
                    key="sent"
                    className="flex items-center gap-4 transition-opacity duration-200 ease-out starting:opacity-0"
                  >
                    <EnvelopeSimpleIcon className="h-4 w-4" />
                    <span>Link do zmiany hasła wysłany</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-4">
                    <EnvelopeSimpleIcon className="h-4 w-4" />
                    <span>Wyślij link do zmiany hasła</span>
                  </div>
                )}
              </Button>
              <Button
                variant={!user.accepted ? 'successOutline' : 'dangerOutline'}
                disabled={
                  !!submitError ||
                  acceptUserMutation.isPending ||
                  unAcceptUserMutation.isPending ||
                  (isOwnAccount && user.accepted)
                }
                onClick={() => void handleAccountAcceptanceToggle()}
              >
                {!user.accepted ? (
                  <div className="flex items-center gap-4">
                    <UserCheckIcon className="h-4 w-4" />
                    <span>Zaakceptuj konto użytkownika</span>
                  </div>
                ) : assignmentWarning?.action === 'deactivate' ? (
                  <div className="flex items-center gap-4">
                    <WarningIcon className="h-4 w-4" />
                    <span>Cofnij akceptację mimo to</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-4">
                    <UserMinusIcon className="h-4 w-4" />
                    <span>Cofnij akceptację konta</span>
                  </div>
                )}
              </Button>
              {allowToRemoveUsers && (
                <form.Subscribe selector={(state) => !selectCanSubmit(state) || state.isSubmitting}>
                  {(isDeleteDisabled) => (
                    <div className="ml-auto">
                      <Button
                        variant={deletionConfirmed ? 'danger' : 'dangerOutline'}
                        disabled={isDeleteDisabled || isOwnAccount}
                        onClick={() => void handleUserDeletion()}
                      >
                        {deletionConfirmed ? (
                          <div
                            key="confirm"
                            className="flex items-center gap-4 transition-opacity duration-200 ease-out starting:opacity-0"
                          >
                            <WarningIcon className="h-4 w-4" />
                            <span>Czy na pewno?</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-4">
                            <TrashIcon className="h-4 w-4" />
                            <span>Usuń</span>
                          </div>
                        )}
                      </Button>
                    </div>
                  )}
                </form.Subscribe>
              )}
            </div>
          </div>
        )}
      </div>
    </form>
  );
}
