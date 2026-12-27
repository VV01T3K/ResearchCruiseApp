import * as zod from 'zod';
import { CurrentUserResponse } from '../currentUserResponse.gen.ts';

export const TokenResponse = zod.object({
  "accessToken": zod.string(),
  "accessTokenExpirationDate": zod.iso.datetime({"offset":true}),
  "refreshTokenExpirationDate": zod.iso.datetime({"offset":true}),
  "user": zod.union([zod.null(),CurrentUserResponse]).optional()
});

export type TokenResponse = zod.input<typeof TokenResponse>;
export type TokenResponseOutput = zod.output<typeof TokenResponse>;
