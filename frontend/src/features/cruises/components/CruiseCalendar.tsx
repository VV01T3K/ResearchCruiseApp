import React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowsOutCardinalIcon } from '@phosphor-icons/react';

import { Button } from '@/components/shared/Button';
import { Guard } from '@/components/shared/Guard';
import { Role } from '@/integrations/auth/types';
import { toast } from '@/components/shared/layout/toast';
import { Calendar } from '@/components/shared/calendar/Calendar';
import { getGetCruisesQueryKey, useUpdateCruise } from '@/api/generated/endpoints/cruises.gen';
import type { CruiseResponse } from '@/api/generated/schemas';
import { getPersonName, isUnassignedPerson } from '@/lib/applications/person';
import { CruiseMonthPicker } from '@/features/cruises/components/CruiseMonthPicker';
import { CruiseFormSchema, mapCruiseToValues } from '@/features/cruises/schemas/form.schema';

type Props = {
  cruises: CruiseResponse[];
};
export function CruiseCalendar({ cruises }: Props) {
  const queryClient = useQueryClient();
  const updateCruiseByIdMutation = useUpdateCruise({
    mutation: {
      onSettled: (_data, error) =>
        error ? queryClient.invalidateQueries({ queryKey: getGetCruisesQueryKey() }) : undefined,
    },
  });
  const [isCalendarEditMode, setIsCalendarEditMode] = React.useState(false);

  function getTitle(cruise: CruiseResponse) {
    if (cruise.title || cruise.shipUnavailable) {
      return cruise.shipUnavailable ? `Blokada ${cruise.title}` : `Rejs ${cruise.title}`;
    }
    return isUnassignedPerson(cruise.mainManager)
      ? 'Rejs bez kierownika'
      : `Kierownik: ${getPersonName(cruise.mainManager)}`;
  }

  function getColor(title: string) {
    let hash = 0;
    for (const char of title) {
      hash = (hash << 5) - hash + char.charCodeAt(0);
    }
    const angle = (hash % 45) + 225; // Shift to blue colors (180-270 degrees)
    return `hsl(${angle}deg 70% 50%)`;
  }

  async function handleCruiseDrop(payload: { event: { id?: string }; nextStart: Date; nextEnd: Date }) {
    if (!payload.event.id) {
      return;
    }

    const cruise = cruises.find((item) => item.id === payload.event.id);
    if (!cruise) {
      return;
    }

    await updateCruiseByIdMutation.mutateAsync(
      {
        cruiseId: cruise.id,
        data: {
          ...CruiseFormSchema.parse({
            ...mapCruiseToValues(cruise),
            startDate: payload.nextStart.toISOString(),
            endDate: payload.nextEnd.toISOString(),
          }),
          revision: cruise.revision,
        },
      },
      {
        onSuccess: () => {
          toast.success('Termin rejsu został zmieniony.');
        },
      }
    );
  }

  const events = React.useMemo(
    () =>
      cruises.map((cruise) => ({
        id: cruise.id,
        title: getTitle(cruise),
        start: new Date(cruise.startDate),
        end: new Date(cruise.endDate),
        link: `/cruises/${cruise.id}`,
        color: cruise.shipUnavailable ? 'var(--color-danger-dark)' : getColor(getTitle(cruise)),
        dragLockedReason: cruise.status === 'ended' ? 'Zakończonego rejsu nie można przenieść.' : undefined,
      })),
    [cruises]
  );

  return (
    <Calendar
      events={events}
      renderMonthPicker={(value, onChange) => <CruiseMonthPicker cruises={cruises} value={value} onChange={onChange} />}
      actions={
        <Guard allowedRoles={[Role.ShipOwner, Role.Administrator]}>
          <div className="flex items-center justify-end gap-4">
            <div role="status" className="text-right text-sm text-muted-foreground">
              {isCalendarEditMode && (
                <>
                  <p className="max-xl:sr-only">Przeciągnij rejs lub blokadę na nowy termin.</p>
                  <p>Zmiany zapisują się od razu.</p>
                </>
              )}
            </div>
            <Button
              variant={isCalendarEditMode ? 'primary' : 'primaryOutline'}
              className="h-11.5 shrink-0"
              onClick={() => setIsCalendarEditMode((prev) => !prev)}
            >
              {isCalendarEditMode ? (
                'Gotowe'
              ) : (
                <>
                  <ArrowsOutCardinalIcon className="h-5 w-5" />
                  Zmień terminy
                </>
              )}
            </Button>
          </div>
        </Guard>
      }
      onEventDrop={isCalendarEditMode ? handleCruiseDrop : undefined}
    />
  );
}
