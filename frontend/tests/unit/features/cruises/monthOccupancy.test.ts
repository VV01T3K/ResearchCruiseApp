import { expect, it } from 'vite-plus/test';

import { countCruisesByMonth } from '@/features/cruises/monthOccupancy';

it('counts a cruise in every month it uses and marks months that only have a blockade', () => {
  const counts = countCruisesByMonth([
    { startDate: '2025-12-30T12:00:00', endDate: '2026-02-02T12:00:00', shipUnavailable: false },
    { startDate: '2026-02-20T12:00:00', endDate: '2026-03-01T00:00:00', shipUnavailable: false },
    { startDate: '2026-04-02T12:00:00', endDate: '2026-04-03T12:00:00', shipUnavailable: true },
  ]);
  const year = 2026 * 12;
  expect([-1, 0, 1, 2, 3].map((month) => counts.get(year + month))).toEqual([1, 1, 2, undefined, 0]);
});
