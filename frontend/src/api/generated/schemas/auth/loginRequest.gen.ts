import * as zod from 'zod';

export const loginRequestEmailMin = 1;

export const loginRequestPasswordMin = 1;



export const LoginRequest = zod.object({
  "email": zod.email().min(loginRequestEmailMin),
  "password": zod.string().min(loginRequestPasswordMin)
});

export type LoginRequest = zod.input<typeof LoginRequest>;
export type LoginRequestOutput = zod.output<typeof LoginRequest>;
