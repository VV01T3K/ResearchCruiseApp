import { expect, it } from 'vite-plus/test';

import { buildEventsByDay } from '@/components/shared/calendar/Calendar';

it('keeps a cruise starting the day after a midnight end in the same row', () => {
  const day = (date: number) => Date.UTC(2026, 5, date);
  const events = [
    { title: 'A', start: new Date(2026, 5, 1, 8), end: new Date(2026, 5, 2) },
    { title: 'B', start: new Date(2026, 5, 2, 8), end: new Date(2026, 5, 2, 16) },
  ];
  const byDay = buildEventsByDay(events, day(1), day(7));
  expect([1, 2, 3].map((date) => byDay.get(day(date))?.map(({ title, row }) => [title, row]))).toEqual([
    [['A', 0]],
    [['B', 0]],
    undefined,
  ]);
});
