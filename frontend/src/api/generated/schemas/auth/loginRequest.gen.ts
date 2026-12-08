import * as zod from 'zod';





export const LoginRequest = zod.object({
  "email": zod.email().min(1),
  "password": zod.string().min(1)
});

export type LoginRequest = zod.input<typeof LoginRequest>;
export type LoginRequestOutput = zod.output<typeof LoginRequest>;
