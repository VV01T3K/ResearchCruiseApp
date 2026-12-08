import * as zod from 'zod';





export const ChangePasswordRequest = zod.object({
  "password": zod.string().min(1),
  "newPassword": zod.string().min(1)
});

export type ChangePasswordRequest = zod.input<typeof ChangePasswordRequest>;
export type ChangePasswordRequestOutput = zod.output<typeof ChangePasswordRequest>;
