import * as zod from 'zod';

export const supervisorEmailUpdateRequestSupervisorEmailMax = 1024;



export const SupervisorEmailUpdateRequest = zod.object({
  "supervisorEmail": zod.email().min(1).max(supervisorEmailUpdateRequestSupervisorEmailMax),
  "revision": zod.string().nullable()
});

export type SupervisorEmailUpdateRequest = zod.input<typeof SupervisorEmailUpdateRequest>;
export type SupervisorEmailUpdateRequestOutput = zod.output<typeof SupervisorEmailUpdateRequest>;
