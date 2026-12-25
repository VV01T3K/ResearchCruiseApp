import { CaretLeftIcon, CaretRightIcon } from '@phosphor-icons/react';
import {
  DndContext,
  DragOverlay,
  pointerWithin,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type UniqueIdentifier,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import React from 'react';

import { Button } from '@/components/shared/Button';
import { CalendarTile } from '@/components/shared/calendar/CalendarTile';
import { MonthPickerPopover } from '@/components/shared/inputs/dates/MonthPickerPopover';
import { dateToUtcDay, getDaysInMonth, months, weekDays } from '@/lib/calendarUtils';
import { useNow } from '@/lib/dateUtils';
import { cn } from '@/lib/utils';
import type { CalendarEvent, CalendarEventWithRow, CalendarEventDropPayload } from './calendarTypes';

const DAY_MS = 24 * 60 * 60 * 1000;
const EMPTY_EVENTS: CalendarEventWithRow[] = [];

function buildEventsByDay(
  events: CalendarEvent[],
  displayedStartDayUtc: number | undefined,
  displayedEndDayUtc: number | undefined
): Map<number, CalendarEventWithRow[]> {
  const eventsByDay = new Map<number, CalendarEventWithRow[]>();
  if (displayedStartDayUtc === undefined || displayedEndDayUtc === undefined) {
    return eventsByDay;
  }

  const visible: Array<{ event: CalendarEvent; startUtcDay: number; endUtcDay: number }> = [];
  for (const event of events) {
    const startUtcDay = dateToUtcDay(event.start);
    const endUtcDay = dateToUtcDay(event.end);
    if (startUtcDay <= displayedEndDayUtc && endUtcDay >= displayedStartDayUtc) {
      visible.push({ event, startUtcDay, endUtcDay });
    }
  }

  visible.sort((a, b) => a.startUtcDay - b.startUtcDay);

  const rowEndDays: number[] = [];
  for (const item of visible) {
    let row = 0;
    while (row < rowEndDays.length && item.startUtcDay <= rowEndDays[row]) {
      row++;
    }
    rowEndDays[row] = item.endUtcDay;

    const eventWithRow: CalendarEventWithRow = { ...item.event, row };
    const endAtMidnight = item.event.end.getHours() === 0 && item.event.end.getMinutes() === 0;
    const firstDay = Math.max(item.startUtcDay, displayedStartDayUtc);
    const lastDay = Math.min(endAtMidnight ? item.endUtcDay - DAY_MS : item.endUtcDay, displayedEndDayUtc);
    for (let day = firstDay; day <= lastDay; day += DAY_MS) {
      let bucket = eventsByDay.get(day);
      if (!bucket) {
        bucket = [];
        eventsByDay.set(day, bucket);
      }
      bucket.push(eventWithRow);
    }
  }

  return eventsByDay;
}

const pointerWithinDayOrGap: CollisionDetection = (args) => {
  const collisions = pointerWithin(args);
  if (collisions.length > 0 || !args.pointerCoordinates) return collisions;
  const { x, y } = args.pointerCoordinates;
  let nearest: { id: UniqueIdentifier; distance: number } | undefined;
  for (const { id } of args.droppableContainers) {
    const rect = args.droppableRects.get(id);
    if (!rect) continue;
    const distance = Math.max(rect.left - x, x - rect.right, rect.top - y, y - rect.bottom);
    if (distance <= 8 && (!nearest || distance < nearest.distance)) nearest = { id, distance };
  }
  return nearest ? [{ id: nearest.id }] : [];
};

type Props = {
  events: CalendarEvent[];
  buttons?: (predefinedButtons: React.ReactNode[]) => React.ReactNode[];
  onEventDrop?: (payload: CalendarEventDropPayload) => Promise<void> | void;
};
export function Calendar({ events, buttons, onEventDrop }: Props) {
  const DRAG_CURSOR_Y_NUDGE = 4;
  const [currentMonth, setCurrentMonth] = React.useState(() => {
    const now = new Date();
    return { month: now.getMonth(), year: now.getFullYear() };
  });
  const monthIndex = currentMonth.year * 12 + currentMonth.month;
  const [shownMonth, setShownMonth] = React.useState({ index: monthIndex, forward: true });
  if (shownMonth.index !== monthIndex) {
    setShownMonth({ index: monthIndex, forward: monthIndex > shownMonth.index });
  }
  const todayUtc = useNow(dateToUtcDay);
  const [dropPreviewDays, setDropPreviewDays] = React.useState<number[]>([]);
  const [activeDragEventId, setActiveDragEventId] = React.useState<string | undefined>(undefined);
  const [pendingDrop, setPendingDrop] = React.useState<
    { eventId: string; nextStartMs: number; nextEndMs: number } | undefined
  >(undefined);
  const [activeDragOverlay, setActiveDragOverlay] = React.useState<
    { title: string; color?: string; spanDays: number; anchorOffset: number } | undefined
  >(undefined);
  const [activeDragPointerOffsetY, setActiveDragPointerOffsetY] = React.useState(0);
  const [overlayScrollOffsetY, setOverlayScrollOffsetY] = React.useState(0);
  const calendarRef = React.useRef<HTMLDivElement>(null);
  const [tileWidth, setTileWidth] = React.useState(0);
  const [dragBlockHeight, setDragBlockHeight] = React.useState(32);
  const [dragBlockRowGap, setDragBlockRowGap] = React.useState(4);
  const [dragWeekRowStep, setDragWeekRowStep] = React.useState(120);

  const updateTileWidth = React.useCallback(() => {
    const calendarElement = calendarRef.current;
    if (!calendarElement) {
      return;
    }

    const dayTiles = calendarElement.querySelectorAll<HTMLElement>('[data-calendar-day-tile]');
    const dayPitch = dayTiles.length > 1 ? dayTiles[1].offsetLeft - dayTiles[0].offsetLeft : 0;
    if (dayPitch > 0) {
      setTileWidth(dayPitch);
    }

    const eventBlock = calendarElement.querySelector<HTMLElement>('[data-calendar-event-block]');
    if (eventBlock) {
      setDragBlockHeight(eventBlock.getBoundingClientRect().height);
    }

    const eventRows = calendarElement.querySelector<HTMLElement>('[data-calendar-event-rows]');
    if (eventRows) {
      const rowGap = Number.parseFloat(window.getComputedStyle(eventRows).rowGap || '0');
      if (Number.isFinite(rowGap)) {
        setDragBlockRowGap(rowGap);
      }
    }

    if (dayTiles.length > 7) {
      const firstRowTop = dayTiles[0].getBoundingClientRect().top;
      const secondRowTop = dayTiles[7].getBoundingClientRect().top;
      const weekStep = secondRowTop - firstRowTop;
      if (Number.isFinite(weekStep) && weekStep > 0) {
        setDragWeekRowStep(weekStep);
      }
    }
  }, []);

  React.useEffect(() => {
    if (!calendarRef.current) return;
    const observer = new ResizeObserver(updateTileWidth);
    observer.observe(calendarRef.current);
    return () => observer.disconnect();
  }, [updateTileWidth]);

  React.useEffect(() => {
    if (!activeDragOverlay) return;
    const updateScroll = () => setOverlayScrollOffsetY(window.scrollY);
    updateScroll();
    window.addEventListener('scroll', updateScroll, { passive: true });
    return () => window.removeEventListener('scroll', updateScroll);
  }, [activeDragOverlay]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { distance: 4 } })
  );

  function getDayNumberFromDropId(dropId: string): number | undefined {
    if (!dropId.startsWith('calendar-day-')) {
      return undefined;
    }
    const parsedDay = Number(dropId.replace('calendar-day-', ''));
    return Number.isFinite(parsedDay) ? parsedDay : undefined;
  }

  function getVisibleSpanDays(calendarEvent: CalendarEvent): number {
    const startDayUtc = dateToUtcDay(calendarEvent.start);
    const endAtMidnight = calendarEvent.end.getHours() === 0 && calendarEvent.end.getMinutes() === 0;
    const endDayUtc = dateToUtcDay(calendarEvent.end) - (endAtMidnight ? DAY_MS : 0);
    return Math.max(1, Math.floor((endDayUtc - startDayUtc) / DAY_MS) + 1);
  }

  function buildDropPreview(activeEventId: string, sourceDayUtc: number, targetDayUtc: number): number[] {
    const draggedEvent = events.find((calendarEvent) => calendarEvent.id === activeEventId);
    if (!draggedEvent) {
      return [];
    }

    const startDayUtc = dateToUtcDay(draggedEvent.start);
    const anchorOffset = Math.floor((sourceDayUtc - startDayUtc) / DAY_MS);
    const previewStartDayUtc = targetDayUtc - anchorOffset * DAY_MS;
    const spanDays = getVisibleSpanDays(draggedEvent);

    return Array.from({ length: spanDays }, (_, index) => previewStartDayUtc + index * DAY_MS);
  }

  function getWeekdayColumn(dayUtc: number): number {
    const utcWeekday = new Date(dayUtc).getUTCDay();
    return utcWeekday === 0 ? 6 : utcWeekday - 1;
  }

  function buildWeeklyOverlaySegments(
    previewStartDayUtc: number,
    spanDays: number
  ): Array<{ startColumn: number; length: number }> {
    const segments: Array<{ startColumn: number; length: number }> = [];
    let remainingDays = spanDays;
    let currentDayUtc = previewStartDayUtc;

    while (remainingDays > 0) {
      const startColumn = getWeekdayColumn(currentDayUtc);
      const daysUntilWeekEnd = 7 - startColumn;
      const length = Math.min(remainingDays, daysUntilWeekEnd);
      segments.push({ startColumn, length });
      remainingDays -= length;
      currentDayUtc += length * DAY_MS;
    }

    return segments;
  }

  function getOverlayAnchorPosition(segments: Array<{ startColumn: number; length: number }>, anchorOffset: number) {
    let coveredDays = 0;
    for (let row = 0; row < segments.length; row++) {
      const segment = segments[row];
      if (anchorOffset < coveredDays + segment.length) {
        return {
          row,
          column: segment.startColumn + (anchorOffset - coveredDays),
        };
      }
      coveredDays += segment.length;
    }

    const lastRow = Math.max(0, segments.length - 1);
    const lastSegment = segments[lastRow];
    return {
      row: lastRow,
      column: Math.max(0, lastSegment.startColumn + lastSegment.length - 1),
    };
  }

  function handleDragStart(event: DragStartEvent) {
    if (!onEventDrop) {
      return;
    }

    const { eventId, sourceDayUtc } = event.active.data.current ?? {};
    if (typeof eventId !== 'string' || typeof sourceDayUtc !== 'number') {
      setActiveDragEventId(undefined);
      setActiveDragOverlay(undefined);
      setDropPreviewDays([]);
      return;
    }

    const draggedEvent = events.find((calendarEvent) => calendarEvent.id === eventId);
    if (!draggedEvent) {
      setActiveDragEventId(undefined);
      setActiveDragOverlay(undefined);
      setDropPreviewDays([]);
      return;
    }

    const startDayUtc = dateToUtcDay(draggedEvent.start);
    const anchorOffset = Math.floor((sourceDayUtc - startDayUtc) / DAY_MS);
    const nextPointerOffsetY = dragBlockHeight * 2.3;

    setActiveDragEventId(eventId);
    setPendingDrop(undefined);
    setActiveDragOverlay({
      title: draggedEvent.title,
      color: draggedEvent.color,
      spanDays: getVisibleSpanDays(draggedEvent),
      anchorOffset,
    });
    setActiveDragPointerOffsetY(nextPointerOffsetY);
    setOverlayScrollOffsetY(window.scrollY);
    setDropPreviewDays(buildDropPreview(eventId, sourceDayUtc, sourceDayUtc));
  }

  function handleDragOver(event: DragOverEvent) {
    if (!onEventDrop || !event.over?.id) {
      setDropPreviewDays([]);
      return;
    }

    const { eventId, sourceDayUtc } = event.active.data.current ?? {};
    if (typeof eventId !== 'string' || typeof sourceDayUtc !== 'number') {
      setDropPreviewDays([]);
      return;
    }

    const targetDayUtc = getDayNumberFromDropId(String(event.over.id));
    if (targetDayUtc === undefined) {
      setDropPreviewDays([]);
      return;
    }

    setDropPreviewDays(buildDropPreview(eventId, sourceDayUtc, targetDayUtc));
  }

  function handleDragCancel() {
    setActiveDragEventId(undefined);
    setActiveDragOverlay(undefined);
    setActiveDragPointerOffsetY(0);
    setDropPreviewDays([]);
    setPendingDrop(undefined);
  }

  async function handleDragEnd(event: DragEndEvent) {
    if (!onEventDrop || !event.over?.id) {
      setActiveDragEventId(undefined);
      setActiveDragOverlay(undefined);
      setActiveDragPointerOffsetY(0);
      setDropPreviewDays([]);
      setPendingDrop(undefined);
      return;
    }

    const { eventId, sourceDayUtc } = event.active.data.current ?? {};
    if (typeof eventId !== 'string' || typeof sourceDayUtc !== 'number') {
      setActiveDragEventId(undefined);
      setActiveDragOverlay(undefined);
      setActiveDragPointerOffsetY(0);
      setDropPreviewDays([]);
      setPendingDrop(undefined);
      return;
    }

    const targetDayId = String(event.over.id);
    const targetDayUtc = getDayNumberFromDropId(targetDayId);
    if (targetDayUtc === undefined) {
      setActiveDragEventId(undefined);
      setActiveDragOverlay(undefined);
      setActiveDragPointerOffsetY(0);
      setDropPreviewDays([]);
      setPendingDrop(undefined);
      return;
    }

    if (targetDayUtc === sourceDayUtc) {
      setActiveDragEventId(undefined);
      setActiveDragOverlay(undefined);
      setActiveDragPointerOffsetY(0);
      setDropPreviewDays([]);
      setPendingDrop(undefined);
      return;
    }

    const draggedEvent = events.find((calendarEvent) => calendarEvent.id === eventId);
    if (!draggedEvent) {
      setActiveDragEventId(undefined);
      setActiveDragOverlay(undefined);
      setActiveDragPointerOffsetY(0);
      setDropPreviewDays([]);
      setPendingDrop(undefined);
      return;
    }

    setActiveDragOverlay(undefined);
    setActiveDragPointerOffsetY(0);

    const dayDelta = Math.round((targetDayUtc - sourceDayUtc) / DAY_MS);

    const nextStart = new Date(draggedEvent.start);
    const nextEnd = new Date(draggedEvent.end);
    nextStart.setUTCDate(nextStart.getUTCDate() + dayDelta);
    nextEnd.setUTCDate(nextEnd.getUTCDate() + dayDelta);
    setPendingDrop({ eventId, nextStartMs: nextStart.getTime(), nextEndMs: nextEnd.getTime() });

    try {
      await Promise.resolve(
        onEventDrop({
          event: draggedEvent,
          sourceDate: new Date(sourceDayUtc),
          targetDate: new Date(targetDayUtc),
          nextStart,
          nextEnd,
        })
      );
    } catch {
      setActiveDragEventId(undefined);
      setDropPreviewDays([]);
      setPendingDrop(undefined);
    }
  }

  const droppedEvent = pendingDrop && events.find((calendarEvent) => calendarEvent.id === pendingDrop.eventId);
  if (
    droppedEvent &&
    droppedEvent.start.getTime() === pendingDrop.nextStartMs &&
    droppedEvent.end.getTime() === pendingDrop.nextEndMs
  ) {
    setActiveDragEventId(undefined);
    setDropPreviewDays([]);
    setPendingDrop(undefined);
  }

  const displayedDays = React.useMemo(
    () => getDaysInMonth(currentMonth).map((date) => ({ date, dayUtc: dateToUtcDay(date) })),
    [currentMonth]
  );
  const displayedStartDayUtc = displayedDays.length > 0 ? displayedDays[0].dayUtc : undefined;
  const displayedEndDayUtc = displayedDays.length > 0 ? displayedDays[displayedDays.length - 1].dayUtc : undefined;
  const eventsByDay = React.useMemo(
    () => buildEventsByDay(events, displayedStartDayUtc, displayedEndDayUtc),
    [events, displayedStartDayUtc, displayedEndDayUtc]
  );
  const dropPreviewSet = React.useMemo(() => new Set(dropPreviewDays), [dropPreviewDays]);

  const overlayVisibleWindow = React.useMemo(() => {
    if (
      !activeDragOverlay ||
      dropPreviewDays.length === 0 ||
      displayedStartDayUtc === undefined ||
      displayedEndDayUtc === undefined
    ) {
      return undefined;
    }

    const previewStartDayUtc = dropPreviewDays[0];
    const previewEndDayUtc = previewStartDayUtc + (activeDragOverlay.spanDays - 1) * DAY_MS;
    const visibleStartDayUtc = Math.max(previewStartDayUtc, displayedStartDayUtc);
    const visibleEndDayUtc = Math.min(previewEndDayUtc, displayedEndDayUtc);

    if (visibleEndDayUtc < visibleStartDayUtc) {
      return undefined;
    }

    const hiddenLeadingDays = Math.floor((visibleStartDayUtc - previewStartDayUtc) / DAY_MS);
    const visibleSpanDays = Math.floor((visibleEndDayUtc - visibleStartDayUtc) / DAY_MS) + 1;
    return {
      visibleStartDayUtc,
      visibleSpanDays,
      hiddenLeadingDays,
    };
  }, [activeDragOverlay, displayedEndDayUtc, displayedStartDayUtc, dropPreviewDays]);

  const overlaySegments =
    overlayVisibleWindow && overlayVisibleWindow.visibleSpanDays > 0
      ? buildWeeklyOverlaySegments(overlayVisibleWindow.visibleStartDayUtc, overlayVisibleWindow.visibleSpanDays)
      : [];

  const visibleAnchorOffset =
    activeDragOverlay && overlayVisibleWindow
      ? Math.max(
          0,
          Math.min(
            overlayVisibleWindow.visibleSpanDays - 1,
            activeDragOverlay.anchorOffset - overlayVisibleWindow.hiddenLeadingDays
          )
        )
      : 0;

  const overlayAnchor =
    overlaySegments.length > 0 ? getOverlayAnchorPosition(overlaySegments, visibleAnchorOffset) : { row: 0, column: 0 };

  const overlayDrawLeft = -(overlayAnchor.column * tileWidth);
  const overlayDrawTop =
    DRAG_CURSOR_Y_NUDGE - activeDragPointerOffsetY - overlayAnchor.row * dragWeekRowStep + overlayScrollOffsetY;

  const defaultButtons = [
    <Button
      key="today"
      onClick={() => setCurrentMonth({ month: new Date().getMonth(), year: new Date().getFullYear() })}
    >
      Wróć do obecnego miesiąca
    </Button>,
  ];

  function handleMonthChange(delta: 1 | -1) {
    const newYear = currentMonth.year;
    const newMonth = currentMonth.month + delta;
    if (newMonth < 0) {
      setCurrentMonth({ month: 11, year: newYear - 1 });
      return;
    }
    if (newMonth > 11) {
      setCurrentMonth({ month: 0, year: newYear + 1 });
      return;
    }
    setCurrentMonth({ month: newMonth, year: newYear });
  }

  return (
    <div ref={calendarRef} className="flex flex-col gap-4 p-4">
      <div className="flex w-full items-center justify-center">
        <Button variant="plain" title="Poprzedni miesiąc" onClick={() => handleMonthChange(-1)}>
          <CaretLeftIcon className="h-8 w-8" />
        </Button>
        <MonthPickerPopover
          value={currentMonth}
          onChange={setCurrentMonth}
          renderDate={({ month, year }) => (
            <div className="w-50 text-center text-2xl">
              {months[month]} {year}
            </div>
          )}
        />

        <Button variant="plain" title="Następny miesiąc" onClick={() => handleMonthChange(1)}>
          <CaretRightIcon className="h-8 w-8" />
        </Button>
      </div>
      <div className="my-4 flex flex-wrap justify-end gap-4">{buttons?.(defaultButtons) ?? defaultButtons}</div>
      <div
        key={monthIndex}
        className={cn(
          'transition-[opacity,translate] duration-200 ease-out starting:opacity-60',
          shownMonth.forward ? 'starting:translate-x-2.5' : 'starting:-translate-x-2.5'
        )}
      >
        <DndContext
          collisionDetection={pointerWithinDayOrGap}
          sensors={sensors}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragCancel={handleDragCancel}
          onDragEnd={(event) => void handleDragEnd(event)}
        >
          <div className="grid grid-cols-7 gap-1">
            {weekDays.map((day) => (
              <div key={day} className="truncate text-center">
                {day}
              </div>
            ))}
            {displayedDays.map(({ date, dayUtc }) => (
              <CalendarTile
                date={date}
                eventsWithRows={eventsByDay.get(dayUtc) ?? EMPTY_EVENTS}
                currentMonth={currentMonth}
                tileWidth={tileWidth}
                enableDragAndDrop={Boolean(onEventDrop)}
                dayDropId={`calendar-day-${dayUtc}`}
                isDropPreview={dropPreviewSet.has(dayUtc)}
                isToday={dayUtc === todayUtc}
                activeDragEventId={activeDragEventId}
                key={dayUtc}
              />
            ))}
          </div>
          <DragOverlay adjustScale={false} dropAnimation={null}>
            {activeDragOverlay && overlaySegments.length > 0 ? (
              <div
                className="pointer-events-none"
                style={{
                  marginLeft: overlayDrawLeft,
                  marginTop: overlayDrawTop,
                }}
              >
                <div
                  className="flex flex-col"
                  style={{ gap: Math.max(dragBlockRowGap, dragWeekRowStep - dragBlockHeight) }}
                >
                  {overlaySegments.map((segment, index) => (
                    <div
                      key={`${activeDragOverlay.title}-${index}`}
                      className={cn(
                        activeDragOverlay.color ? 'bg-[var(--color)]' : 'bg-primary',
                        'h-8 rounded-lg p-2 text-sm text-inverse-foreground opacity-80 shadow-md'
                      )}
                      style={
                        {
                          '--color': activeDragOverlay.color,
                          width: Math.max(40, segment.length * tileWidth - 20),
                          marginLeft: segment.startColumn * tileWidth,
                        } as React.CSSProperties
                      }
                    >
                      <div className="truncate">{index === 0 ? activeDragOverlay.title : ''}</div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>
    </div>
  );
}
