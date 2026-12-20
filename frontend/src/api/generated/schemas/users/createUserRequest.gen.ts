import * as zod from 'zod';

export const createUserRequestEmailMin = 1;

export const createUserRequestFirstNameMin = 1;

export const createUserRequestLastNameMin = 1;

export const createUserRequestRolesMin = 1;



export const CreateUserRequest = zod.object({
  "email": zod.email().min(createUserRequestEmailMin),
  "firstName": zod.string().min(createUserRequestFirstNameMin),
  "lastName": zod.string().min(createUserRequestLastNameMin),
  "roles": zod.array(zod.string()).min(createUserRequestRolesMin)
});

export type CreateUserRequest = zod.input<typeof CreateUserRequest>;
export type CreateUserRequestOutput = zod.output<typeof CreateUserRequest>;
