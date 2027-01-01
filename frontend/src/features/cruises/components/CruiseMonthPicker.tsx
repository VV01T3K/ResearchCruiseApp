import { Popover } from '@base-ui/react/popover';
import { CalendarDotIcon, CaretDownIcon, CaretLeftIcon, CaretRightIcon } from '@phosphor-icons/react';
import React from 'react';

import type { CruiseResponse } from '@/api/generated/schemas';
import { PickerPopup } from '@/components/inputs/dates/PickerPopup';
import type { CalendarMonth } from '@/components/shared/calendar/calendarTypes';
import { countCruisesByMonth } from '@/features/cruises/monthOccupancy';
import { months } from '@/lib/calendarUtils';
import { useNow } from '@/lib/dateUtils';
import { plural } from '@/lib/plural';
import { cn } from '@/lib/utils';

const segmentClassName =
  'flex cursor-pointer items-center justify-center transition-colors duration-150 ease-out hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-hidden focus-visible:ring-inset';

type Props = {
  cruises: CruiseResponse[];
  value: CalendarMonth;
  onChange: (month: CalendarMonth) => void;
};
export function CruiseMonthPicker({ cruises, value, onChange }: Props) {
  const [expanded, setExpanded] = React.useState(false);

  function changeMonth(delta: 1 | -1) {
    const next = new Date(value.year, value.month + delta);
    onChange({ month: next.getMonth(), year: next.getFullYear() });
  }

  return (
    <Popover.Root open={expanded} onOpenChange={setExpanded} modal={false}>
      <div className="flex h-11.5 divide-x divide-border rounded-lg border border-border bg-surface">
        <button
          type="button"
          title="Poprzedni miesiąc"
          className={cn(segmentClassName, 'w-12 rounded-l-lg')}
          onClick={() => changeMonth(-1)}
        >
          <CaretLeftIcon className="h-5 w-5" />
        </button>
        <Popover.Trigger className={cn(segmentClassName, 'group w-56 gap-3 text-xl font-bold')}>
          {months[value.month]} {value.year}
          <CaretDownIcon className="h-4 w-4 transition-transform duration-150 ease-out group-aria-expanded:rotate-180" />
        </Popover.Trigger>
        <button
          type="button"
          title="Następny miesiąc"
          className={cn(segmentClassName, 'w-12 rounded-r-lg')}
          onClick={() => changeMonth(1)}
        >
          <CaretRightIcon className="h-5 w-5" />
        </button>
      </div>
      <PickerPopup aria-label="Wybierz miesiąc">
        <MonthMenu
          cruises={cruises}
          value={value}
          onSelect={(month) => {
            onChange(month);
            setExpanded(false);
          }}
        />
      </PickerPopup>
    </Popover.Root>
  );
}

function MonthMenu({
  cruises,
  value,
  onSelect,
}: {
  cruises: CruiseResponse[];
  value: CalendarMonth;
  onSelect: (month: CalendarMonth) => void;
}) {
  const [{ year, step }, setShownYear] = React.useState({ year: value.year, step: 0 });
  const counts = countCruisesByMonth(cruises);
  const currentMonth = useNow((now) => now.getFullYear() * 12 + now.getMonth());

  const slideClassName = cn(
    'transition-[translate] duration-130 ease-out',
    step === 1 && 'starting:translate-x-6',
    step === -1 && 'starting:-translate-x-6'
  );

  return (
    <div className="w-85 p-3">
      <div className="mb-2.5 flex h-10 items-center rounded-lg bg-surface-subtle p-1 tabular-nums">
        {[-1, 0, 1].map((offset) =>
          offset === 0 ? (
            <h2 key={offset} aria-live="polite" className="flex-2 text-center text-lg font-bold">
              <span key={year} className={cn('block', slideClassName)}>
                {year}
              </span>
            </h2>
          ) : (
            <button
              key={offset}
              type="button"
              aria-label={`${offset === 1 ? 'Następny' : 'Poprzedni'} rok, ${year + offset}`}
              className={cn(
                'group flex flex-3 cursor-pointer items-center text-xs text-neutral-600 hover:text-primary focus-visible:ring-0! focus-visible:outline-hidden',
                offset === 1 && 'flex-row-reverse'
              )}
              onClick={() => setShownYear({ year: year + offset, step: offset })}
            >
              <span className="flex h-8 w-10 items-center justify-center rounded-md bg-surface text-foreground shadow-sm group-hover:bg-primary-50 group-hover:text-primary group-focus-visible:ring-2 group-focus-visible:ring-primary group-active:bg-primary-100">
                {offset === 1 ? <CaretRightIcon className="size-5" /> : <CaretLeftIcon className="size-5" />}
              </span>
              <span key={year} className={cn('flex-1', slideClassName)}>
                {year + offset}
              </span>
            </button>
          )
        )}
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {months.map((name, month) => {
          const count = counts.get(year * 12 + month);
          const isViewed = year === value.year && month === value.month;
          const isCurrent = year * 12 + month === currentMonth;
          return (
            <button
              key={name}
              type="button"
              aria-current={isViewed || undefined}
              className={cn(
                'relative flex h-13 cursor-pointer flex-col rounded-lg px-2 py-1.5 text-left text-sm inset-ring inset-ring-border-muted hover:bg-primary-50 focus-visible:outline-hidden',
                count === undefined && 'text-muted-foreground',
                isViewed && 'bg-primary-100 text-primary inset-ring-0 hover:bg-primary-100'
              )}
              onClick={() => onSelect({ month, year })}
            >
              <span className={cn(isViewed && 'font-bold', isCurrent && 'text-primary')}>
                {name}
                {isCurrent && <span className="sr-only"> (bieżący miesiąc)</span>}
              </span>
              {!!count && (
                <span className={cn('text-xs', !isViewed && 'text-muted-foreground')}>
                  {count} {plural(count, 'rejs', 'rejsy', 'rejsów')}
                </span>
              )}
              {isCurrent && <CalendarDotIcon aria-hidden className="absolute right-2 bottom-2.5 size-4 text-primary" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
