import * as zod from 'zod';







export const RegisterAccountRequest = zod.object({
  "email": zod.email().min(1),
  "password": zod.string().min(1),
  "firstName": zod.string().min(1),
  "lastName": zod.string().min(1)
});

export type RegisterAccountRequest = zod.input<typeof RegisterAccountRequest>;
export type RegisterAccountRequestOutput = zod.output<typeof RegisterAccountRequest>;
