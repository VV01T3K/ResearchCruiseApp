import {
  faker
} from '@faker-js/faker';

import {
  HttpResponse,
  http
} from 'msw';
import type {
  HttpResponseResolver,
  PathParams,
  RequestHandlerOptions
} from 'msw';

import type {
  CurrentUserResponse,
  LoginRequest,
  RegisterAccountRequest,
  RequestPasswordResetRequest,
  ResendConfirmationEmailRequest,
  ResetPasswordRequest,
  TokenResponse
} from '../../schemas';


export const getLoginResponseCurrentUserResponseMock = (overrideResponse: Partial<CurrentUserResponse> = {}): CurrentUserResponse => ({...{id: faker.helpers.fromRegExp("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$"), email: faker.string.alpha({length: {min: 10, max: 20}}), firstName: faker.string.alpha({length: {min: 10, max: 20}}), lastName: faker.string.alpha({length: {min: 10, max: 20}}), roles: Array.from({ length: faker.number.int({min: 1, max: 10}) }, (_, i) => i + 1).map(() => (faker.string.alpha({length: {min: 10, max: 20}}))), emailConfirmed: faker.datatype.boolean(), accepted: faker.datatype.boolean()}, ...overrideResponse});

export const getLoginResponseMock = (overrideResponse: Partial<Extract<TokenResponse, object>> = {}): TokenResponse => ({accessToken: faker.string.alpha({length: {min: 10, max: 20}}), accessTokenExpirationDate: faker.date.past().toISOString().slice(0, 19) + 'Z', refreshTokenExpirationDate: faker.date.past().toISOString().slice(0, 19) + 'Z', user: faker.helpers.arrayElement([null,{...getLoginResponseCurrentUserResponseMock()},]), ...overrideResponse})

export const getRefreshTokensResponseCurrentUserResponseMock = (overrideResponse: Partial<CurrentUserResponse> = {}): CurrentUserResponse => ({...{id: faker.helpers.fromRegExp("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$"), email: faker.string.alpha({length: {min: 10, max: 20}}), firstName: faker.string.alpha({length: {min: 10, max: 20}}), lastName: faker.string.alpha({length: {min: 10, max: 20}}), roles: Array.from({ length: faker.number.int({min: 1, max: 10}) }, (_, i) => i + 1).map(() => (faker.string.alpha({length: {min: 10, max: 20}}))), emailConfirmed: faker.datatype.boolean(), accepted: faker.datatype.boolean()}, ...overrideResponse});

export const getRefreshTokensResponseMock = (overrideResponse: Partial<Extract<TokenResponse, object>> = {}): TokenResponse => ({accessToken: faker.string.alpha({length: {min: 10, max: 20}}), accessTokenExpirationDate: faker.date.past().toISOString().slice(0, 19) + 'Z', refreshTokenExpirationDate: faker.date.past().toISOString().slice(0, 19) + 'Z', user: faker.helpers.arrayElement([null,{...getRefreshTokensResponseCurrentUserResponseMock()},]), ...overrideResponse})

export const getGetCurrentSessionResponseCurrentUserResponseMock = (overrideResponse: Partial<CurrentUserResponse> = {}): CurrentUserResponse => ({...{id: faker.helpers.fromRegExp("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$"), email: faker.string.alpha({length: {min: 10, max: 20}}), firstName: faker.string.alpha({length: {min: 10, max: 20}}), lastName: faker.string.alpha({length: {min: 10, max: 20}}), roles: Array.from({ length: faker.number.int({min: 1, max: 10}) }, (_, i) => i + 1).map(() => (faker.string.alpha({length: {min: 10, max: 20}}))), emailConfirmed: faker.datatype.boolean(), accepted: faker.datatype.boolean()}, ...overrideResponse});

export const getGetCurrentSessionResponseTokenResponseMock = (overrideResponse: Partial<TokenResponse> = {}): TokenResponse => ({...{accessToken: faker.string.alpha({length: {min: 10, max: 20}}), accessTokenExpirationDate: faker.date.past().toISOString().slice(0, 19) + 'Z', refreshTokenExpirationDate: faker.date.past().toISOString().slice(0, 19) + 'Z', user: faker.helpers.arrayElement([null,{...getGetCurrentSessionResponseCurrentUserResponseMock()},])}, ...overrideResponse});

export const getGetCurrentSessionResponseMock = (): null | TokenResponse => (faker.helpers.arrayElement([null,{...getGetCurrentSessionResponseTokenResponseMock()},]))


export const getLoginMockHandler = (overrideResponse?: TokenResponse | ((info: Parameters<HttpResponseResolver<PathParams, LoginRequest>>[0]) => Promise<TokenResponse> | TokenResponse), options?: RequestHandlerOptions) => {
  return http.post<PathParams, LoginRequest>('*/api/auth/login', async (info: Parameters<HttpResponseResolver<PathParams, LoginRequest>>[0]) => {


    return HttpResponse.json(overrideResponse !== undefined
    ? (typeof overrideResponse === "function" ? await overrideResponse(info) : overrideResponse)
    : getLoginResponseMock(),
      { status: 200
      })
  }, options)
}

export const getRefreshTokensMockHandler = (overrideResponse?: TokenResponse | ((info: Parameters<HttpResponseResolver>[0]) => Promise<TokenResponse> | TokenResponse), options?: RequestHandlerOptions) => {
  return http.post('*/api/auth/refresh', async (info: Parameters<HttpResponseResolver>[0]) => {


    return HttpResponse.json(overrideResponse !== undefined
    ? (typeof overrideResponse === "function" ? await overrideResponse(info) : overrideResponse)
    : getRefreshTokensResponseMock(),
      { status: 200
      })
  }, options)
}

export const getGetCurrentSessionMockHandler = (overrideResponse?: null | TokenResponse | ((info: Parameters<HttpResponseResolver>[0]) => Promise<null | TokenResponse> | null | TokenResponse), options?: RequestHandlerOptions) => {
  return http.get('*/api/auth/session', async (info: Parameters<HttpResponseResolver>[0]) => {


    return HttpResponse.json(overrideResponse !== undefined
    ? (typeof overrideResponse === "function" ? await overrideResponse(info) : overrideResponse)
    : getGetCurrentSessionResponseMock(),
      { status: 200
      })
  }, options)
}

export const getLogoutMockHandler = (overrideResponse?: void | ((info: Parameters<HttpResponseResolver>[0]) => Promise<void> | void), options?: RequestHandlerOptions) => {
  return http.post('*/api/auth/logout', async (info: Parameters<HttpResponseResolver>[0]) => {
  if (typeof overrideResponse === 'function') {await overrideResponse(info); }

    return new HttpResponse(null,
      { status: 204
      })
  }, options)
}

export const getRegisterAccountMockHandler = (overrideResponse?: void | ((info: Parameters<HttpResponseResolver<PathParams, RegisterAccountRequest>>[0]) => Promise<void> | void), options?: RequestHandlerOptions) => {
  return http.post<PathParams, RegisterAccountRequest>('*/api/auth/register', async (info: Parameters<HttpResponseResolver<PathParams, RegisterAccountRequest>>[0]) => {
  if (typeof overrideResponse === 'function') {await overrideResponse(info); }

    return new HttpResponse(null,
      { status: 201
      })
  }, options)
}

export const getConfirmEmailMockHandler = (overrideResponse?: void | ((info: Parameters<HttpResponseResolver>[0]) => Promise<void> | void), options?: RequestHandlerOptions) => {
  return http.get('*/api/auth/confirm-email', async (info: Parameters<HttpResponseResolver>[0]) => {
  if (typeof overrideResponse === 'function') {await overrideResponse(info); }

    return new HttpResponse(null,
      { status: 204
      })
  }, options)
}

export const getResendConfirmationEmailMockHandler = (overrideResponse?: void | ((info: Parameters<HttpResponseResolver<PathParams, ResendConfirmationEmailRequest>>[0]) => Promise<void> | void), options?: RequestHandlerOptions) => {
  return http.post<PathParams, ResendConfirmationEmailRequest>('*/api/auth/resend-confirmation-email', async (info: Parameters<HttpResponseResolver<PathParams, ResendConfirmationEmailRequest>>[0]) => {
  if (typeof overrideResponse === 'function') {await overrideResponse(info); }

    return new HttpResponse(null,
      { status: 204
      })
  }, options)
}

export const getRequestPasswordResetMockHandler = (overrideResponse?: void | ((info: Parameters<HttpResponseResolver<PathParams, RequestPasswordResetRequest>>[0]) => Promise<void> | void), options?: RequestHandlerOptions) => {
  return http.post<PathParams, RequestPasswordResetRequest>('*/api/auth/password-reset-request', async (info: Parameters<HttpResponseResolver<PathParams, RequestPasswordResetRequest>>[0]) => {
  if (typeof overrideResponse === 'function') {await overrideResponse(info); }

    return new HttpResponse(null,
      { status: 204
      })
  }, options)
}

export const getResetPasswordMockHandler = (overrideResponse?: void | ((info: Parameters<HttpResponseResolver<PathParams, ResetPasswordRequest>>[0]) => Promise<void> | void), options?: RequestHandlerOptions) => {
  return http.post<PathParams, ResetPasswordRequest>('*/api/auth/password-reset', async (info: Parameters<HttpResponseResolver<PathParams, ResetPasswordRequest>>[0]) => {
  if (typeof overrideResponse === 'function') {await overrideResponse(info); }

    return new HttpResponse(null,
      { status: 204
      })
  }, options)
}
export const getAuthMock = () => [
  getLoginMockHandler(),
  getRefreshTokensMockHandler(),
  getGetCurrentSessionMockHandler(),
  getLogoutMockHandler(),
  getRegisterAccountMockHandler(),
  getConfirmEmailMockHandler(),
  getResendConfirmationEmailMockHandler(),
  getRequestPasswordResetMockHandler(),
  getResetPasswordMockHandler()
]
