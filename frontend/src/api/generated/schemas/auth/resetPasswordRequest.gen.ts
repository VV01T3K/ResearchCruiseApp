import * as zod from 'zod';

export const resetPasswordRequestEmailBase64Min = 1;

export const resetPasswordRequestResetCodeMin = 1;

export const resetPasswordRequestPasswordMin = 1;



export const ResetPasswordRequest = zod.object({
  "emailBase64": zod.string().min(resetPasswordRequestEmailBase64Min),
  "resetCode": zod.string().min(resetPasswordRequestResetCodeMin),
  "password": zod.string().min(resetPasswordRequestPasswordMin),
  "passwordConfirm": zod.string()
});

export type ResetPasswordRequest = zod.input<typeof ResetPasswordRequest>;
export type ResetPasswordRequestOutput = zod.output<typeof ResetPasswordRequest>;
