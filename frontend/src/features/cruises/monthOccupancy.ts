import type { CruiseResponse } from '@/api/generated/schemas';

const monthIndex = (date: Date) => date.getFullYear() * 12 + date.getMonth();

/** The number of cruises in each month (year * 12 + month). A month with only blockades has 0. */
export function countCruisesByMonth(cruises: Pick<CruiseResponse, 'startDate' | 'endDate' | 'shipUnavailable'>[]) {
  const counts = new Map<number, number>();
  for (const { startDate, endDate, shipUnavailable } of cruises) {
    const start = new Date(startDate);
    // A cruise that ends at midnight does not use the day that starts then.
    const lastMoment = new Date(Math.max(start.getTime(), new Date(endDate).getTime() - 1));
    for (let index = monthIndex(start); index <= monthIndex(lastMoment); index++) {
      counts.set(index, (counts.get(index) ?? 0) + (shipUnavailable ? 0 : 1));
    }
  }
  return counts;
}
