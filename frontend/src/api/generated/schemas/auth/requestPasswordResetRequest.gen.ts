import * as zod from 'zod';




export const RequestPasswordResetRequest = zod.object({
  "email": zod.email().min(1)
});

export type RequestPasswordResetRequest = zod.input<typeof RequestPasswordResetRequest>;
export type RequestPasswordResetRequestOutput = zod.output<typeof RequestPasswordResetRequest>;
