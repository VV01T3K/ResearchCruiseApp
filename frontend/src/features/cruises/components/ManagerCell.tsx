import { useCallback, useMemo, useState } from 'react';
import type { RowData } from '@tanstack/react-table';

import { Avatar } from '@/components/shared/Avatar';
import type { Cell } from '@/integrations/tanstack/table/features';
import { cn } from '@/lib/utils';

// Every manager cell in a column needs the same widest name, so measure it once per row list.
const widestNames = new WeakMap<object, Map<string, number>>();
let measureContext: CanvasRenderingContext2D | null = null;

function getMeasureContext() {
  measureContext ??= document.createElement('canvas').getContext('2d')!;
  return measureContext;
}

function widestName(rows: { getValue: (columnId: string) => unknown }[], columnId: string, font: string) {
  let byColumn = widestNames.get(rows);
  if (!byColumn) {
    byColumn = new Map<string, number>();
    widestNames.set(rows, byColumn);
  }
  const key = `${columnId}|${font}`;
  let width = byColumn.get(key);
  if (width === undefined) {
    const ctx = getMeasureContext();
    ctx.font = font;
    width = 0;
    for (const row of rows) {
      const measured = ctx.measureText(row.getValue(columnId) as string).width;
      if (measured > width) width = measured;
    }
    byColumn.set(key, width);
  }
  return width;
}

type ColumnMetrics = {
  width: number;
  font: string;
  rem: number;
};

type ColumnTracker = {
  metrics: ColumnMetrics;
  elements: Set<HTMLDivElement>;
  listeners: Set<(metrics: ColumnMetrics) => void>;
  observed: HTMLDivElement | null;
  observer: ResizeObserver | null;
};

const EMPTY_METRICS: ColumnMetrics = { width: 0, font: '', rem: 16 };
const columnTrackers = new WeakMap<object, Map<string, ColumnTracker>>();

function getColumnTracker(table: object, columnId: string): ColumnTracker {
  let byColumn = columnTrackers.get(table);
  if (!byColumn) {
    byColumn = new Map();
    columnTrackers.set(table, byColumn);
  }
  let tracker = byColumn.get(columnId);
  if (!tracker) {
    tracker = {
      metrics: EMPTY_METRICS,
      elements: new Set(),
      listeners: new Set(),
      observed: null,
      observer: null,
    };
    byColumn.set(columnId, tracker);
  }
  return tracker;
}

function measureColumn(element: HTMLDivElement, tracker: ColumnTracker) {
  const width = element.clientWidth;
  const font = getComputedStyle(element).font;
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const prev = tracker.metrics;
  if (prev.width === width && prev.font === font && prev.rem === rem) return;
  const next: ColumnMetrics = { width, font, rem };
  tracker.metrics = next;
  for (const listener of tracker.listeners) {
    listener(next);
  }
}

function observeColumn(element: HTMLDivElement, tracker: ColumnTracker) {
  tracker.observer?.disconnect();
  tracker.observed = element;
  const observer = new ResizeObserver(() => measureColumn(element, tracker));
  observer.observe(element);
  tracker.observer = observer;
}

type Props<T extends RowData> = {
  context: ReturnType<Cell<T>['getContext']>;
  avatarName: string;
};

export function ManagerCell<T extends RowData>({ context, avatarName }: Props<T>) {
  'use no memo';
  const table = context.table;
  const rows = table.getRowModel().rows;
  const columnId = context.column.id;
  const name = context.getValue() as string;
  const [metrics, setMetrics] = useState<ColumnMetrics>(() => getColumnTracker(table, columnId).metrics);

  const ref = useCallback(
    (element: HTMLDivElement) => {
      const tracker = getColumnTracker(table, columnId);
      tracker.elements.add(element);
      tracker.listeners.add(setMetrics);
      if (!tracker.observed) {
        measureColumn(element, tracker);
        observeColumn(element, tracker);
      } else {
        setMetrics((prev) => (prev === tracker.metrics ? prev : tracker.metrics));
      }
      return () => {
        tracker.elements.delete(element);
        tracker.listeners.delete(setMetrics);
        if (tracker.observed === element) {
          tracker.observer?.disconnect();
          const next = tracker.elements.values().next().value;
          if (next) {
            observeColumn(next, tracker);
          } else {
            tracker.observed = null;
            tracker.observer = null;
          }
        }
      };
    },
    [table, columnId]
  );

  const groupWidth = useMemo(() => {
    if (!metrics.font) return Infinity;
    return Math.ceil(widestName(rows, columnId, metrics.font) + 3 * metrics.rem);
  }, [rows, columnId, metrics.font, metrics.rem]);
  const inline = groupWidth <= metrics.width;

  return (
    <div ref={ref}>
      <div
        className={cn('mx-auto flex items-center', inline ? 'gap-2' : 'flex-col gap-1')}
        style={inline ? { width: groupWidth } : undefined}
      >
        <div className="size-10 shrink-0">
          <Avatar fullName={avatarName} variant="small" />
        </div>
        <span className={inline ? 'whitespace-nowrap' : 'line-clamp-2 text-center'} title={inline ? undefined : name}>
          {name}
        </span>
      </div>
    </div>
  );
}
