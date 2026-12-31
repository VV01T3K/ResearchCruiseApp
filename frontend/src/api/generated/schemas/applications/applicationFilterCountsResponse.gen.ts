import * as zod from 'zod';

export const ApplicationFilterCountsResponse = zod.object({
  "year": zod.record(zod.string(), zod.int()),
  "status": zod.record(zod.string(), zod.int()),
  "cruiseManager": zod.record(zod.string(), zod.int())
});

export type ApplicationFilterCountsResponse = zod.input<typeof ApplicationFilterCountsResponse>;
export type ApplicationFilterCountsResponseOutput = zod.output<typeof ApplicationFilterCountsResponse>;
