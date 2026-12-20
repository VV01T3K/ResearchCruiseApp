import * as zod from 'zod';

export const resendConfirmationEmailRequestEmailMin = 1;



export const ResendConfirmationEmailRequest = zod.object({
  "email": zod.email().min(resendConfirmationEmailRequestEmailMin)
});

export type ResendConfirmationEmailRequest = zod.input<typeof ResendConfirmationEmailRequest>;
export type ResendConfirmationEmailRequestOutput = zod.output<typeof ResendConfirmationEmailRequest>;
