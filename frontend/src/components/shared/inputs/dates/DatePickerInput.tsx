import { Popover } from '@base-ui/react/popover';
import { PickerClearButton, PickerPopup, pickerTriggerClassName } from '@/components/inputs/dates/PickerPopup';
import { hasErrors } from '@/components/inputs/invalidInput';
import { useInputAria } from '@/components/inputs/useInputAria';
import { CalendarDotIcon, CaretLeftIcon, CaretRightIcon } from '@phosphor-icons/react';
import React from 'react';
import { Button } from '@/components/shared/Button';
import { parseBackendDateTime, parseCalendarDate, toCalendarDateValue } from '@/lib/dateUtils';
import { MonthPickerPopover } from '@/components/shared/inputs/dates/MonthPickerPopover';
import { TimePickerInput } from '@/components/shared/inputs/dates/TimePickerInput';
import { InputErrorsList } from '@/components/shared/inputs/parts/InputErrorsList';
import { InputErrorTriangle } from '@/components/shared/inputs/parts/InputErrorTriangle';
import { InputHelper } from '@/components/shared/inputs/parts/InputHelper';
import { InputLabel } from '@/components/shared/inputs/parts/InputLabel';
import { dateToUtcDay, getDaysInMonth, shortWeekDays } from '@/lib/calendarUtils';
import { cn } from '@/lib/utils';

type Props = {
  name: string;
  value: string | undefined;

  onChange?: (value: string | undefined) => void;
  onBlur?: () => void;
  errors?: string[];
  label?: React.ReactNode;
  showRequiredAsterisk?: boolean;
  disabled?: boolean;
  helper?: React.ReactNode;
  placeholder?: string;
  minimalDate?: Date;
  maximalDate?: Date;
  selectionStartDate?: Date;
  'aria-label'?: string;
  type?: 'date' | 'datetime';
  timeLabel?: string;
};
export function DatePickerInput({
  name,
  value,
  onChange,
  onBlur,
  errors,
  label,
  showRequiredAsterisk,
  disabled,
  helper,
  placeholder = 'Wybierz datę',
  type = 'date',
  minimalDate,
  maximalDate,
  selectionStartDate,
  timeLabel,
  'aria-label': ariaLabel,
}: Props) {
  const aria = useInputAria(errors, helper);
  const selectedDate = getDateFromValue(value, type);
  const [hoveredDate, setHoveredDate] = React.useState<Date | undefined>(undefined);
  const [expanded, setExpanded] = React.useState(false);
  const clearRef = React.useRef<HTMLButtonElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const [visibleMonth, setVisibleMonth] = React.useState(() => {
    const now = new Date();
    return { month: now.getMonth(), year: now.getFullYear() };
  });

  const shownValue = selectedDate
    ? selectedDate.toLocaleDateString('pl-PL', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: type === 'datetime' && !timeLabel ? '2-digit' : undefined,
        minute: type === 'datetime' && !timeLabel ? '2-digit' : undefined,
      })
    : placeholder;
  const fieldName = ariaLabel ?? (typeof label === 'string' ? label : undefined);

  function handleOpenChange(open: boolean, details: Popover.Root.ChangeEventDetails) {
    if (details.reason === 'outside-press' && clearRef.current?.contains(details.event.target as Node)) {
      details.cancel();
      return;
    }
    const dateToShow = selectedDate ?? (minimalDate && minimalDate > new Date() ? minimalDate : undefined);
    if (open && dateToShow) {
      setVisibleMonth({ month: dateToShow.getMonth(), year: dateToShow.getFullYear() });
    }
    setExpanded(open);
    if (!open) onBlur?.();
  }

  function handleResetSelection(evt: React.MouseEvent) {
    onChange?.(undefined);
    setExpanded(false);
    onBlur?.();
    triggerRef.current?.focus();
    evt.stopPropagation();
    evt.preventDefault();
  }

  function handleMonthChange(delta: 1 | -1) {
    const newYear = visibleMonth.year;
    const newMonth = visibleMonth.month + delta;
    if (newMonth < 0) {
      setVisibleMonth({ month: 11, year: newYear - 1 });
      return;
    }
    if (newMonth > 11) {
      setVisibleMonth({ month: 0, year: newYear + 1 });
      return;
    }
    setVisibleMonth({ month: newMonth, year: newYear });
  }

  function handleDateSelection(newDate: Date) {
    if (newDate.getMonth() !== visibleMonth.month) {
      setVisibleMonth({ month: newDate.getMonth(), year: newDate.getFullYear() });
      return;
    }

    if (minimalDate && newDate < minimalDate) {
      newDate = minimalDate;
    } else if (maximalDate && newDate > maximalDate) {
      newDate = maximalDate;
    }

    onChange?.(getValueFromDate(newDate, type));
  }

  const timeInput = (
    <TimePickerInput
      name={name}
      value={
        selectedDate && {
          hours: selectedDate?.getHours(),
          minutes: selectedDate?.getMinutes(),
        }
      }
      label={timeLabel && 'Godzina'}
      aria-label={timeLabel ?? 'Godzina'}
      disabled={disabled || !selectedDate}
      placeholder={disabled ? 'Nie podano' : 'Najpierw wybierz dzień'}
      onChange={(x) => {
        const newDate = new Date(selectedDate ?? new Date());
        newDate.setHours(x?.hours ?? 0);
        newDate.setMinutes(x?.minutes ?? 0);
        onChange?.(getValueFromDate(newDate, type));
      }}
      onBlur={onBlur}
      minimalTime={
        minimalDate && selectedDate && dateToUtcDay(minimalDate) === dateToUtcDay(selectedDate)
          ? {
              hours: minimalDate?.getHours(),
              minutes: minimalDate?.getMinutes(),
            }
          : undefined
      }
      maximalTime={
        maximalDate && selectedDate && dateToUtcDay(maximalDate) === dateToUtcDay(selectedDate)
          ? {
              hours: maximalDate?.getHours(),
              minutes: maximalDate?.getMinutes(),
            }
          : undefined
      }
    />
  );

  return (
    <Popover.Root open={expanded} onOpenChange={handleOpenChange} modal={false}>
      <div className="flex flex-col">
        <div className={cn(timeLabel && 'flex gap-2')}>
          <div className="min-w-0 flex-1">
            <InputLabel name={aria.id} value={label} showRequiredAsterisk={showRequiredAsterisk} />
            <div className="relative">
              <input type="hidden" name={name} value={value ?? ''} disabled={disabled} />
              <Popover.Trigger
                ref={triggerRef}
                name={name}
                disabled={disabled}
                {...aria.inputProps}
                aria-label={fieldName && `${fieldName}: ${shownValue}`}
                className={pickerTriggerClassName({ disabled, errors })}
              >
                {shownValue}
                <span className="flex items-center gap-2">
                  <InputErrorTriangle errors={errors} />
                  {selectedDate && !disabled && <span className="w-4" />}
                  {(!selectedDate || disabled) && <CalendarDotIcon className="h-4 w-4" />}
                </span>
              </Popover.Trigger>
              {selectedDate && !disabled && (
                <PickerClearButton
                  ref={clearRef}
                  aria-label="Wyczyść datę"
                  onClick={handleResetSelection}
                  onMouseDown={(evt) => evt.preventDefault()}
                />
              )}
            </div>
          </div>
          {type === 'datetime' && timeLabel && <div className="w-48 shrink-0">{timeInput}</div>}
        </div>
        <div className={cn('flex flex-col justify-between text-sm', hasErrors(errors) || helper ? 'mt-2' : '')}>
          <InputHelper id={aria.helperId} helper={helper} />
          <InputErrorsList id={aria.errorId} errors={errors} />
        </div>
      </div>
      <PickerPopup aria-label="Wybierz datę" align="start">
        <div className="flex w-72 items-center justify-between px-2 pt-2">
          <Button
            variant="plain"
            size="plain"
            aria-label="Poprzedni miesiąc"
            onClick={() => handleMonthChange(-1)}
            className="grid size-8 place-items-center rounded-lg hover:bg-surface-subtle"
          >
            <CaretLeftIcon className="h-4 w-4" />
          </Button>

          <span className="inline-flex items-center justify-center font-bold">
            <MonthPickerPopover value={visibleMonth} onChange={setVisibleMonth} />
          </span>

          <Button
            variant="plain"
            size="plain"
            aria-label="Następny miesiąc"
            onClick={() => handleMonthChange(1)}
            className="grid size-8 place-items-center rounded-lg hover:bg-surface-subtle"
          >
            <CaretRightIcon className="h-4 w-4" />
          </Button>
        </div>
        <div className="grid w-72 grid-cols-7 px-2 pt-1 pb-2" onMouseLeave={() => setHoveredDate(undefined)}>
          {shortWeekDays.map((day) => (
            <div key={day} className="pb-1 text-center text-xs font-semibold text-muted-foreground">
              {day}
            </div>
          ))}
          {getDaysInMonth(visibleMonth).map((date) => (
            <CalendarDateTile
              key={date.getTime()}
              date={date}
              selectedDate={selectedDate}
              selectionStartDate={selectionStartDate}
              hoveredDate={hoveredDate}
              minimalDate={minimalDate}
              maximalDate={maximalDate}
              visibleMonth={visibleMonth}
              setHoveredDate={setHoveredDate}
              handleDateSelection={handleDateSelection}
            />
          ))}
        </div>
        {type === 'datetime' && !timeLabel && <div className="w-72 p-2">{timeInput}</div>}
      </PickerPopup>
    </Popover.Root>
  );
}

function getDateFromValue(value: string | undefined, type: 'date' | 'datetime'): Date | undefined {
  if (!value) {
    return undefined;
  }
  return type === 'date' ? parseCalendarDate(value) : parseBackendDateTime(value);
}

function getValueFromDate(date: Date | undefined, type: 'date' | 'datetime'): string | undefined {
  if (!date) {
    return undefined;
  }

  return type === 'date' ? toCalendarDateValue(date) : date.toISOString();
}

type CalendarDateTileProps = {
  date: Date;
  selectedDate?: Date;
  selectionStartDate?: Date;
  hoveredDate?: Date;
  minimalDate?: Date;
  maximalDate?: Date;
  visibleMonth: { month: number; year: number };
  setHoveredDate: (date: Date | undefined) => void;
  handleDateSelection: (date: Date) => void;
};
function CalendarDateTile({
  date,
  selectedDate,
  selectionStartDate,
  hoveredDate,
  minimalDate,
  maximalDate,
  visibleMonth,
  setHoveredDate,
  handleDateSelection,
}: CalendarDateTileProps) {
  if (selectedDate) {
    date.setHours(selectedDate.getHours());
    date.setMinutes(selectedDate.getMinutes());
  }

  const dateUtc = dateToUtcDay(date),
    selectedDateUtc = selectedDate && dateToUtcDay(selectedDate),
    selectionStartDateUtc = selectionStartDate && dateToUtcDay(selectionStartDate),
    hoveredDateUtc = hoveredDate && dateToUtcDay(hoveredDate);

  const isFirstDayOfSelection = selectionStartDate && selectionStartDateUtc === dateUtc,
    isSelected = selectedDateUtc === dateUtc,
    isHovered = hoveredDate && dateUtc === hoveredDateUtc,
    isHoveredBetweenSelection =
      selectionStartDateUtc && hoveredDateUtc && dateUtc >= selectionStartDateUtc && dateUtc <= hoveredDateUtc,
    isInSelectedRange =
      selectionStartDateUtc && selectedDateUtc && dateUtc >= selectionStartDateUtc && dateUtc <= selectedDateUtc,
    isPreviewing = selectionStartDateUtc && hoveredDateUtc && hoveredDateUtc >= selectionStartDateUtc,
    isAllowed =
      (!minimalDate || dateUtc >= dateToUtcDay(minimalDate)) && (!maximalDate || dateUtc <= dateToUtcDay(maximalDate)),
    isVisibleMonth = date.getMonth() === visibleMonth.month;
  return (
    <div
      key={date.getTime()}
      className={cn(
        isFirstDayOfSelection ? 'rounded-l-full' : '',
        (isPreviewing ? isHovered : isSelected) ? 'rounded-r-full' : '',
        (isPreviewing ? isHoveredBetweenSelection : isInSelectedRange) ? 'bg-primary-100' : '',
        'mt-0.5'
      )}
      onMouseEnter={() => setHoveredDate(date)}
      onClick={() => handleDateSelection(date)}
    >
      <Button
        variant="plain"
        size="plain"
        className={cn(
          (isPreviewing ? isHovered : isSelected)
            ? 'bg-primary !text-inverse-foreground'
            : isSelected
              ? 'bg-primary-100 text-primary'
              : 'hover:bg-primary-200',
          isFirstDayOfSelection ? '!bg-surface font-bold !text-primary ring-2 ring-primary ring-inset' : '',
          'mx-auto grid size-9 place-items-center rounded-full text-sm',
          !isVisibleMonth || !isAllowed ? 'text-neutral-400' : '',
          !isAllowed ? 'hover:bg-surface-subtle' : ''
        )}
        disabled={!isAllowed}
      >
        {date.getDate()}
      </Button>
    </div>
  );
}
