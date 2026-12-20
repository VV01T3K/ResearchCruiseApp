import * as zod from 'zod';

export const changePasswordRequestPasswordMin = 1;

export const changePasswordRequestNewPasswordMin = 1;



export const ChangePasswordRequest = zod.object({
  "password": zod.string().min(changePasswordRequestPasswordMin),
  "newPassword": zod.string().min(changePasswordRequestNewPasswordMin)
});

export type ChangePasswordRequest = zod.input<typeof ChangePasswordRequest>;
export type ChangePasswordRequestOutput = zod.output<typeof ChangePasswordRequest>;
