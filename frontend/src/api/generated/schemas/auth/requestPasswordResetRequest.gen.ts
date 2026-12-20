import * as zod from 'zod';

export const requestPasswordResetRequestEmailMin = 1;



export const RequestPasswordResetRequest = zod.object({
  "email": zod.email().min(requestPasswordResetRequestEmailMin)
});

export type RequestPasswordResetRequest = zod.input<typeof RequestPasswordResetRequest>;
export type RequestPasswordResetRequestOutput = zod.output<typeof RequestPasswordResetRequest>;
