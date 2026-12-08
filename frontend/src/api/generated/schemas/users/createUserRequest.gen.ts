import * as zod from 'zod';







export const CreateUserRequest = zod.object({
  "email": zod.email().min(1),
  "firstName": zod.string().min(1),
  "lastName": zod.string().min(1),
  "roles": zod.array(zod.string()).min(1)
});

export type CreateUserRequest = zod.input<typeof CreateUserRequest>;
export type CreateUserRequestOutput = zod.output<typeof CreateUserRequest>;
