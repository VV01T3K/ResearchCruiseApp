import * as zod from 'zod';

export const replaceUserRoleRequestRoleNameMin = 1;



export const ReplaceUserRoleRequest = zod.object({
  "roleName": zod.string().min(replaceUserRoleRequestRoleNameMin)
});

export type ReplaceUserRoleRequest = zod.input<typeof ReplaceUserRoleRequest>;
export type ReplaceUserRoleRequestOutput = zod.output<typeof ReplaceUserRoleRequest>;
