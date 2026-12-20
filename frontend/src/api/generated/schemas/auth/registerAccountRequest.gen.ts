import * as zod from 'zod';

export const registerAccountRequestEmailMin = 1;

export const registerAccountRequestPasswordMin = 1;

export const registerAccountRequestFirstNameMin = 1;

export const registerAccountRequestLastNameMin = 1;



export const RegisterAccountRequest = zod.object({
  "email": zod.email().min(registerAccountRequestEmailMin),
  "password": zod.string().min(registerAccountRequestPasswordMin),
  "firstName": zod.string().min(registerAccountRequestFirstNameMin),
  "lastName": zod.string().min(registerAccountRequestLastNameMin)
});

export type RegisterAccountRequest = zod.input<typeof RegisterAccountRequest>;
export type RegisterAccountRequestOutput = zod.output<typeof RegisterAccountRequest>;
