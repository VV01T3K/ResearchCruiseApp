import * as zod from 'zod';






export const ResetPasswordRequest = zod.object({
  "emailBase64": zod.string().min(1),
  "resetCode": zod.string().min(1),
  "password": zod.string().min(1),
  "passwordConfirm": zod.string()
});

export type ResetPasswordRequest = zod.input<typeof ResetPasswordRequest>;
export type ResetPasswordRequestOutput = zod.output<typeof ResetPasswordRequest>;
