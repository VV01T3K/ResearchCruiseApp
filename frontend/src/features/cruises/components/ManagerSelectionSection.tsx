import { Collapsible } from '@base-ui/react/collapsible';
import { useSelector } from '@tanstack/react-form';
import { useQuery } from '@tanstack/react-query';
import React from 'react';

import { Accordion } from '@/components/shared/Accordion';
import { Alert } from '@/components/shared/Alert';
import type { ComboboxInputOption } from '@/components/inputs/ComboboxInput';
import { mapPersonToLabel, mapPersonToText } from '@/lib/applications/PersonMappers';
import { comparePeople, isUnassignedPerson } from '@/lib/applications/person';
import { useTypedAppFormContext } from '@/integrations/tanstack/form/hook';
import { CruiseApplicationCandidateResponse } from '@/api/generated/schemas';
import { UserOption } from '@/api/generated/schemas';
import { cruiseFormDefaultValues } from '@/features/cruises/schemas/form.schema';
import { getGetAvailableCruiseManagersSuspenseQueryOptions } from '@/api/generated/endpoints/users.gen';
import type { CruiseManagerResponse, CruiseResponse } from '@/api/generated/schemas';

export function ManagerSelectionSection({
  cruise,
  cruiseApplications,
  isReadonly,
}: {
  cruise?: CruiseResponse;
  cruiseApplications: CruiseApplicationCandidateResponse[];
  isReadonly: boolean;
}) {
  const form = useTypedAppFormContext({ defaultValues: cruiseFormDefaultValues });
  const usersQuery = useQuery({
    ...getGetAvailableCruiseManagersSuspenseQueryOptions(),
    enabled: !isReadonly,
    staleTime: 30_000,
  });
  const cruiseApplicationIds = useSelector(form.store, (state) => state.values.cruiseApplicationIds);
  const selectedCruiseManagerId = useSelector(form.store, (state) => state.values.mainManagerId);
  const selectedDeputyManagerId = useSelector(form.store, (state) => state.values.deputyManagerId);

  const people = React.useMemo(() => withCruiseManagers(usersQuery.data ?? [], cruise), [cruise, usersQuery.data]);

  const users = React.useMemo(() => {
    if (!isReadonly) return getAllUsersForDropdown(people, cruiseApplications, cruiseApplicationIds);
    return [...new Set([selectedCruiseManagerId, selectedDeputyManagerId])]
      .map((id) => people.find((person) => person.id === id))
      .filter((person): person is UserOption => person !== undefined)
      .map(mapPersonToLabel);
  }, [cruiseApplications, cruiseApplicationIds, isReadonly, people, selectedCruiseManagerId, selectedDeputyManagerId]);

  const cruiseManagersNotAssignedToApplication = React.useMemo(
    () =>
      isReadonly
        ? []
        : getCruiseManagersNotAssignedToApplication(
            usersQuery.data ?? [],
            [selectedCruiseManagerId, selectedDeputyManagerId],
            cruiseApplications,
            cruiseApplicationIds
          ),
    [
      cruiseApplications,
      cruiseApplicationIds,
      isReadonly,
      selectedCruiseManagerId,
      selectedDeputyManagerId,
      usersQuery.data,
    ]
  );

  return (
    <Accordion title="3. Kierownik główny i zastępca kierownika głównego" expandedByDefault>
      {!isReadonly && (
        <Collapsible.Root open={cruiseManagersNotAssignedToApplication.length > 0}>
          <Collapsible.Panel className="h-(--collapsible-panel-height) overflow-hidden transition-[height,opacity] duration-200 ease-out data-[ending-style]:h-0 data-[ending-style]:opacity-0 data-[starting-style]:h-0 data-[starting-style]:opacity-0">
            {cruiseManagersNotAssignedToApplication.length > 0 && (
              <Alert variant="warning">
                Nie przypisano {cruiseManagersNotAssignedToApplication.map(mapPersonToText).join(' i ')} do żadnego
                zgłoszenia dołączonego do rejsu.
              </Alert>
            )}
          </Collapsible.Panel>
        </Collapsible.Root>
      )}

      <div className="my-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        <form.AppField name="mainManagerId">
          {(field) => (
            <field.ComboboxField
              allOptions={users}
              label="Kierownik główny"
              placeholder="Wybierz kierownika głównego"
              disabled={isReadonly}
            />
          )}
        </form.AppField>

        <form.AppField name="deputyManagerId">
          {(field) => (
            <field.ComboboxField
              allOptions={users}
              label="Zastępca kierownika głównego"
              placeholder="Wybierz zastępcę kierownika głównego"
              disabled={isReadonly}
            />
          )}
        </form.AppField>
      </div>
    </Accordion>
  );
}

function checkIfCruiseManagerIsAssignedToAnyApplication(
  managerId: string,
  cruiseApplications: CruiseApplicationCandidateResponse[],
  selectedCruiseApplicationsIds: string[]
) {
  return cruiseApplications.some(
    (application) =>
      (selectedCruiseApplicationsIds.includes(application.id) && application.cruiseManagerId === managerId) ||
      application.deputyManagerId === managerId
  );
}

function getCruiseManagersNotAssignedToApplication(
  users: CruiseManagerResponse[],
  selectedUsersIds: string[],
  cruiseApplications: CruiseApplicationCandidateResponse[],
  selectedCruiseApplicationsIds: string[]
): CruiseManagerResponse[] {
  return selectedUsersIds
    .map((userId) => users.find((user) => user.id === userId))
    .filter((user) => {
      if (user === undefined) return false;
      return !checkIfCruiseManagerIsAssignedToAnyApplication(
        user.id,
        cruiseApplications,
        selectedCruiseApplicationsIds
      );
    })
    .filter((user): user is CruiseManagerResponse => user !== undefined);
}

// The cruise response has no email, so prefer the managers list.
function withCruiseManagers(users: CruiseManagerResponse[], cruise: CruiseResponse | undefined): UserOption[] {
  if (!cruise) return users;
  const missing = [cruise.mainManager, cruise.deputyManager]
    .filter((person, index, all) => all.findIndex((other) => other.id === person.id) === index)
    .filter((person) => !isUnassignedPerson(person) && !users.some((user) => user.id === person.id))
    .map((person) => ({ ...person, email: '' }));
  return [...users, ...missing];
}

function getAllUsersForDropdown(
  users: UserOption[],
  cruiseApplications: CruiseApplicationCandidateResponse[],
  selectedCruiseApplicationsIds: string[]
): ComboboxInputOption[] {
  const assignedUserIds = new Set<string>();
  cruiseApplications.forEach((application) => {
    if (selectedCruiseApplicationsIds.includes(application.id)) {
      if (application.cruiseManagerId) {
        assignedUserIds.add(application.cruiseManagerId);
      }
      if (application.deputyManagerId) {
        assignedUserIds.add(application.deputyManagerId);
      }
    }
  });

  const sortedByName = users.toSorted(comparePeople);
  const assignedUsers = sortedByName.filter((user) => assignedUserIds.has(user.id));
  const unassignedUsers = sortedByName.filter((user) => !assignedUserIds.has(user.id));

  const sortedUsers = [...assignedUsers, ...unassignedUsers];

  return sortedUsers.map(mapPersonToLabel);
}
