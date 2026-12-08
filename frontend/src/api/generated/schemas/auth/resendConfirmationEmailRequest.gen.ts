import * as zod from 'zod';




export const ResendConfirmationEmailRequest = zod.object({
  "email": zod.email().min(1)
});

export type ResendConfirmationEmailRequest = zod.input<typeof ResendConfirmationEmailRequest>;
export type ResendConfirmationEmailRequestOutput = zod.output<typeof ResendConfirmationEmailRequest>;
