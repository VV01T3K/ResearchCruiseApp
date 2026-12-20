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
  ChangePasswordRequest,
  CreateUserRequest,
  CruiseEffectsResponse,
  CruiseManagerResponse,
  CurrentUserResponse,
  ImportPublicationRequest,
  ImportPublicationsResponse,
  PublicationResponse,
  ReplaceUserRoleRequest,
  UpdateUserRequest,
  UserAssignmentsResponse,
  UserResponse
} from '../../schemas';


export const getGetCurrentUserResponseMock = (overrideResponse: Partial<Extract<CurrentUserResponse, object>> = {}): CurrentUserResponse => ({id: faker.helpers.fromRegExp("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$"), email: faker.string.alpha({length: {min: 10, max: 20}}), firstName: faker.string.alpha({length: {min: 10, max: 20}}), lastName: faker.string.alpha({length: {min: 10, max: 20}}), roles: Array.from({ length: faker.number.int({min: 1, max: 10}) }, (_, i) => i + 1).map(() => (faker.string.alpha({length: {min: 10, max: 20}}))), emailConfirmed: faker.datatype.boolean(), accepted: faker.datatype.boolean(), ...overrideResponse})

export const getGetCurrentUserCruiseEffectsResponseMock = (overrideResponse: Partial<Extract<CruiseEffectsResponse, object>> = {}): CruiseEffectsResponse => ({items: Array.from({ length: faker.number.int({min: 1, max: 10}) }, (_, i) => i + 1).map(() => ({id: faker.helpers.fromRegExp("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$"), userId: faker.helpers.fromRegExp("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$"), effect: {type: faker.string.alpha({length: {min: 10, max: 20}}), title: faker.helpers.arrayElement([faker.string.alpha({length: {min: 10, max: 20}}), null]), magazine: faker.helpers.arrayElement([faker.string.alpha({length: {min: 10, max: 20}}), null]), author: faker.helpers.arrayElement([faker.string.alpha({length: {min: 10, max: 20}}), null]), institution: faker.helpers.arrayElement([faker.string.alpha({length: {min: 10, max: 20}}), null]), date: faker.helpers.arrayElement([faker.string.alpha({length: {min: 10, max: 20}}), null]), startDate: faker.helpers.arrayElement([faker.string.alpha({length: {min: 10, max: 20}}), null]), endDate: faker.helpers.arrayElement([faker.string.alpha({length: {min: 10, max: 20}}), null]), financingAmount: faker.helpers.arrayElement([faker.string.alpha({length: {min: 10, max: 20}}), null]), financingApproved: faker.helpers.arrayElement([faker.string.alpha({length: {min: 10, max: 20}}), null]), description: faker.helpers.arrayElement([faker.string.alpha({length: {min: 10, max: 20}}), null]), securedAmount: faker.helpers.arrayElement([faker.string.alpha({length: {min: 10, max: 20}}), null]), ministerialPoints: faker.helpers.arrayElement([faker.string.alpha({length: {min: 10, max: 20}}), null]), done: faker.string.alpha({length: {min: 10, max: 20}}), publicationMinisterialPoints: faker.helpers.arrayElement([faker.string.alpha({length: {min: 10, max: 20}}), null]), managerConditionMet: faker.string.alpha({length: {min: 10, max: 20}}), deputyConditionMet: faker.string.alpha({length: {min: 10, max: 20}})}, points: faker.string.alpha({length: {min: 10, max: 20}}), cruiseApplicationId: faker.string.alpha({length: {min: 10, max: 20}})})), skippedCount: faker.number.int(), ...overrideResponse})

export const getGetCurrentUserPublicationsResponseMock = (overrideResponse?: PublicationResponse[]): PublicationResponse[] => (overrideResponse ?? Array.from({ length: faker.number.int({min: 1, max: 10}) }, (_, i) => i + 1).map(() => ({id: faker.helpers.fromRegExp("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$"), category: faker.string.alpha({length: {min: 10, max: 20}}), doi: faker.helpers.arrayElement([faker.string.alpha({length: {min: 10, max: 20}}), null]), authors: faker.helpers.arrayElement([faker.string.alpha({length: {min: 10, max: 20}}), null]), title: faker.helpers.arrayElement([faker.string.alpha({length: {min: 10, max: 20}}), null]), magazine: faker.helpers.arrayElement([faker.string.alpha({length: {min: 10, max: 20}}), null]), year: faker.helpers.arrayElement([faker.string.alpha({length: {min: 10, max: 20}}), null]), ministerialPoints: faker.string.alpha({length: {min: 10, max: 20}})})))

export const getImportCurrentUserPublicationsResponseMock = (overrideResponse: Partial<Extract<ImportPublicationsResponse, object>> = {}): ImportPublicationsResponse => ({imported: faker.number.int(), alreadyExisting: faker.number.int(), ...overrideResponse})

export const getGetUsersResponseMock = (overrideResponse?: UserResponse[]): UserResponse[] => (overrideResponse ?? Array.from({ length: faker.number.int({min: 1, max: 10}) }, (_, i) => i + 1).map(() => ({id: faker.helpers.fromRegExp("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$"), email: faker.string.alpha({length: {min: 10, max: 20}}), firstName: faker.string.alpha({length: {min: 10, max: 20}}), lastName: faker.string.alpha({length: {min: 10, max: 20}}), roles: Array.from({ length: faker.number.int({min: 1, max: 10}) }, (_, i) => i + 1).map(() => (faker.string.alpha({length: {min: 10, max: 20}}))), emailConfirmed: faker.datatype.boolean(), accepted: faker.datatype.boolean()})))

export const getGetAvailableCruiseManagersResponseMock = (overrideResponse?: CruiseManagerResponse[]): CruiseManagerResponse[] => (overrideResponse ?? Array.from({ length: faker.number.int({min: 1, max: 10}) }, (_, i) => i + 1).map(() => ({id: faker.helpers.fromRegExp("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$"), email: faker.string.alpha({length: {min: 10, max: 20}}), firstName: faker.string.alpha({length: {min: 10, max: 20}}), lastName: faker.string.alpha({length: {min: 10, max: 20}})})))

export const getGetUserAssignmentsResponseMock = (overrideResponse: Partial<Extract<UserAssignmentsResponse, object>> = {}): UserAssignmentsResponse => ({applications: Array.from({ length: faker.number.int({min: 1, max: 10}) }, (_, i) => i + 1).map(() => ({id: faker.helpers.fromRegExp("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$"), number: faker.string.alpha({length: {min: 10, max: 20}}), isDeputy: faker.datatype.boolean(), status: faker.helpers.arrayElement(['draft','waitingForSupervisor','acceptedBySupervisor','deniedBySupervisor','accepted','denied','formBRequired','formBFilled','undertaken','reported'] as const)})), cruises: Array.from({ length: faker.number.int({min: 1, max: 10}) }, (_, i) => i + 1).map(() => ({id: faker.helpers.fromRegExp("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$"), number: faker.string.alpha({length: {min: 10, max: 20}}), isDeputy: faker.datatype.boolean(), status: faker.helpers.arrayElement(['new','confirmed','ended'] as const)})), closedCount: faker.number.int(), ...overrideResponse})


export const getGetCurrentUserMockHandler = (overrideResponse?: CurrentUserResponse | ((info: Parameters<HttpResponseResolver>[0]) => Promise<CurrentUserResponse> | CurrentUserResponse), options?: RequestHandlerOptions) => {
  return http.get('*/api/users/me', async (info: Parameters<HttpResponseResolver>[0]) => {


    return HttpResponse.json(overrideResponse !== undefined
    ? (typeof overrideResponse === "function" ? await overrideResponse(info) : overrideResponse)
    : getGetCurrentUserResponseMock(),
      { status: 200
      })
  }, options)
}

export const getChangeCurrentUserPasswordMockHandler = (overrideResponse?: void | ((info: Parameters<HttpResponseResolver<PathParams, ChangePasswordRequest>>[0]) => Promise<void> | void), options?: RequestHandlerOptions) => {
  return http.patch<PathParams, ChangePasswordRequest>('*/api/users/me/password', async (info: Parameters<HttpResponseResolver<PathParams, ChangePasswordRequest>>[0]) => {
  if (typeof overrideResponse === 'function') {await overrideResponse(info); }

    return new HttpResponse(null,
      { status: 204
      })
  }, options)
}

export const getGetCurrentUserCruiseEffectsMockHandler = (overrideResponse?: CruiseEffectsResponse | ((info: Parameters<HttpResponseResolver>[0]) => Promise<CruiseEffectsResponse> | CruiseEffectsResponse), options?: RequestHandlerOptions) => {
  return http.get('*/api/users/me/cruise-effects', async (info: Parameters<HttpResponseResolver>[0]) => {


    return HttpResponse.json(overrideResponse !== undefined
    ? (typeof overrideResponse === "function" ? await overrideResponse(info) : overrideResponse)
    : getGetCurrentUserCruiseEffectsResponseMock(),
      { status: 200
      })
  }, options)
}

export const getGetCurrentUserPublicationsMockHandler = (overrideResponse?: PublicationResponse[] | ((info: Parameters<HttpResponseResolver>[0]) => Promise<PublicationResponse[]> | PublicationResponse[]), options?: RequestHandlerOptions) => {
  return http.get('*/api/users/me/publications', async (info: Parameters<HttpResponseResolver>[0]) => {


    return HttpResponse.json(overrideResponse !== undefined
    ? (typeof overrideResponse === "function" ? await overrideResponse(info) : overrideResponse)
    : getGetCurrentUserPublicationsResponseMock(),
      { status: 200
      })
  }, options)
}

export const getDeleteAllCurrentUserPublicationsMockHandler = (overrideResponse?: void | ((info: Parameters<HttpResponseResolver>[0]) => Promise<void> | void), options?: RequestHandlerOptions) => {
  return http.delete('*/api/users/me/publications', async (info: Parameters<HttpResponseResolver>[0]) => {
  if (typeof overrideResponse === 'function') {await overrideResponse(info); }

    return new HttpResponse(null,
      { status: 204
      })
  }, options)
}

export const getImportCurrentUserPublicationsMockHandler = (overrideResponse?: ImportPublicationsResponse | ((info: Parameters<HttpResponseResolver<PathParams, ImportPublicationRequest[]>>[0]) => Promise<ImportPublicationsResponse> | ImportPublicationsResponse), options?: RequestHandlerOptions) => {
  return http.post<PathParams, ImportPublicationRequest[]>('*/api/users/me/publications/import', async (info: Parameters<HttpResponseResolver<PathParams, ImportPublicationRequest[]>>[0]) => {


    return HttpResponse.json(overrideResponse !== undefined
    ? (typeof overrideResponse === "function" ? await overrideResponse(info) : overrideResponse)
    : getImportCurrentUserPublicationsResponseMock(),
      { status: 200
      })
  }, options)
}

export const getDeleteCurrentUserPublicationMockHandler = (overrideResponse?: void | ((info: Parameters<HttpResponseResolver<{ publicationId: string }>>[0]) => Promise<void> | void), options?: RequestHandlerOptions) => {
  return http.delete<{ publicationId: string }>('*/api/users/me/publications/:publicationId', async (info: Parameters<HttpResponseResolver<{ publicationId: string }>>[0]) => {
  if (typeof overrideResponse === 'function') {await overrideResponse(info); }

    return new HttpResponse(null,
      { status: 204
      })
  }, options)
}

export const getGetUsersMockHandler = (overrideResponse?: UserResponse[] | ((info: Parameters<HttpResponseResolver>[0]) => Promise<UserResponse[]> | UserResponse[]), options?: RequestHandlerOptions) => {
  return http.get('*/api/users', async (info: Parameters<HttpResponseResolver>[0]) => {


    return HttpResponse.json(overrideResponse !== undefined
    ? (typeof overrideResponse === "function" ? await overrideResponse(info) : overrideResponse)
    : getGetUsersResponseMock(),
      { status: 200
      })
  }, options)
}

export const getCreateUserMockHandler = (overrideResponse?: void | ((info: Parameters<HttpResponseResolver<PathParams, CreateUserRequest>>[0]) => Promise<void> | void), options?: RequestHandlerOptions) => {
  return http.post<PathParams, CreateUserRequest>('*/api/users', async (info: Parameters<HttpResponseResolver<PathParams, CreateUserRequest>>[0]) => {
  if (typeof overrideResponse === 'function') {await overrideResponse(info); }

    return new HttpResponse(null,
      { status: 201
      })
  }, options)
}

export const getGetAvailableCruiseManagersMockHandler = (overrideResponse?: CruiseManagerResponse[] | ((info: Parameters<HttpResponseResolver>[0]) => Promise<CruiseManagerResponse[]> | CruiseManagerResponse[]), options?: RequestHandlerOptions) => {
  return http.get('*/api/users/available-cruise-managers', async (info: Parameters<HttpResponseResolver>[0]) => {


    return HttpResponse.json(overrideResponse !== undefined
    ? (typeof overrideResponse === "function" ? await overrideResponse(info) : overrideResponse)
    : getGetAvailableCruiseManagersResponseMock(),
      { status: 200
      })
  }, options)
}

export const getUpdateUserMockHandler = (overrideResponse?: void | ((info: Parameters<HttpResponseResolver<{ userId: string }, UpdateUserRequest>>[0]) => Promise<void> | void), options?: RequestHandlerOptions) => {
  return http.patch<{ userId: string }, UpdateUserRequest>('*/api/users/:userId', async (info: Parameters<HttpResponseResolver<{ userId: string }, UpdateUserRequest>>[0]) => {
  if (typeof overrideResponse === 'function') {await overrideResponse(info); }

    return new HttpResponse(null,
      { status: 204
      })
  }, options)
}

export const getDeleteUserMockHandler = (overrideResponse?: void | ((info: Parameters<HttpResponseResolver<{ userId: string }>>[0]) => Promise<void> | void), options?: RequestHandlerOptions) => {
  return http.delete<{ userId: string }>('*/api/users/:userId', async (info: Parameters<HttpResponseResolver<{ userId: string }>>[0]) => {
  if (typeof overrideResponse === 'function') {await overrideResponse(info); }

    return new HttpResponse(null,
      { status: 204
      })
  }, options)
}

export const getAcceptUserMockHandler = (overrideResponse?: void | ((info: Parameters<HttpResponseResolver<{ userId: string }>>[0]) => Promise<void> | void), options?: RequestHandlerOptions) => {
  return http.put<{ userId: string }>('*/api/users/:userId/acceptance', async (info: Parameters<HttpResponseResolver<{ userId: string }>>[0]) => {
  if (typeof overrideResponse === 'function') {await overrideResponse(info); }

    return new HttpResponse(null,
      { status: 204
      })
  }, options)
}

export const getDeactivateUserMockHandler = (overrideResponse?: void | ((info: Parameters<HttpResponseResolver<{ userId: string }>>[0]) => Promise<void> | void), options?: RequestHandlerOptions) => {
  return http.delete<{ userId: string }>('*/api/users/:userId/acceptance', async (info: Parameters<HttpResponseResolver<{ userId: string }>>[0]) => {
  if (typeof overrideResponse === 'function') {await overrideResponse(info); }

    return new HttpResponse(null,
      { status: 204
      })
  }, options)
}

export const getAddUserRoleMockHandler = (overrideResponse?: void | ((info: Parameters<HttpResponseResolver<{ userId: string; roleName: string }>>[0]) => Promise<void> | void), options?: RequestHandlerOptions) => {
  return http.put<{ userId: string; roleName: string }>('*/api/users/:userId/roles/:roleName', async (info: Parameters<HttpResponseResolver<{ userId: string; roleName: string }>>[0]) => {
  if (typeof overrideResponse === 'function') {await overrideResponse(info); }

    return new HttpResponse(null,
      { status: 204
      })
  }, options)
}

export const getRemoveUserRoleMockHandler = (overrideResponse?: void | ((info: Parameters<HttpResponseResolver<{ userId: string; roleName: string }>>[0]) => Promise<void> | void), options?: RequestHandlerOptions) => {
  return http.delete<{ userId: string; roleName: string }>('*/api/users/:userId/roles/:roleName', async (info: Parameters<HttpResponseResolver<{ userId: string; roleName: string }>>[0]) => {
  if (typeof overrideResponse === 'function') {await overrideResponse(info); }

    return new HttpResponse(null,
      { status: 204
      })
  }, options)
}

export const getReplaceUserRoleMockHandler = (overrideResponse?: void | ((info: Parameters<HttpResponseResolver<{ userId: string }, ReplaceUserRoleRequest>>[0]) => Promise<void> | void), options?: RequestHandlerOptions) => {
  return http.put<{ userId: string }, ReplaceUserRoleRequest>('*/api/users/:userId/role', async (info: Parameters<HttpResponseResolver<{ userId: string }, ReplaceUserRoleRequest>>[0]) => {
  if (typeof overrideResponse === 'function') {await overrideResponse(info); }

    return new HttpResponse(null,
      { status: 204
      })
  }, options)
}

export const getGetUserAssignmentsMockHandler = (overrideResponse?: UserAssignmentsResponse | ((info: Parameters<HttpResponseResolver<{ userId: string }>>[0]) => Promise<UserAssignmentsResponse> | UserAssignmentsResponse), options?: RequestHandlerOptions) => {
  return http.get<{ userId: string }>('*/api/users/:userId/assignments', async (info: Parameters<HttpResponseResolver<{ userId: string }>>[0]) => {


    return HttpResponse.json(overrideResponse !== undefined
    ? (typeof overrideResponse === "function" ? await overrideResponse(info) : overrideResponse)
    : getGetUserAssignmentsResponseMock(),
      { status: 200
      })
  }, options)
}
export const getUsersMock = () => [
  getGetCurrentUserMockHandler(),
  getChangeCurrentUserPasswordMockHandler(),
  getGetCurrentUserCruiseEffectsMockHandler(),
  getGetCurrentUserPublicationsMockHandler(),
  getDeleteAllCurrentUserPublicationsMockHandler(),
  getImportCurrentUserPublicationsMockHandler(),
  getDeleteCurrentUserPublicationMockHandler(),
  getGetUsersMockHandler(),
  getCreateUserMockHandler(),
  getGetAvailableCruiseManagersMockHandler(),
  getUpdateUserMockHandler(),
  getDeleteUserMockHandler(),
  getAcceptUserMockHandler(),
  getDeactivateUserMockHandler(),
  getAddUserRoleMockHandler(),
  getRemoveUserRoleMockHandler(),
  getReplaceUserRoleMockHandler(),
  getGetUserAssignmentsMockHandler()
]
