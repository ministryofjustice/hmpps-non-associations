import { randomUUID } from 'node:crypto'

import cookieSession from 'cookie-session'
import express, { type Express } from 'express'
import { NotFound } from 'http-errors'
import { AuthenticationClient } from '@ministryofjustice/hmpps-auth-clients'

import nunjucksSetup from '../../utils/nunjucksSetup'
import applicationInfo from '../../applicationInfo'
import errorHandler from '../../errorHandler'
import breadcrumbs from '../../middleware/breadcrumbs'
import userPermissions from '../../middleware/userPermissions'
import setUpHealthChecks from '../../middleware/setUpHealthChecks'
import {
  userRolePrison,
  userRoleGlobalSearch,
  userRoleInactiveBookings,
  userRoleManageNonAssociations,
} from '../../data/constants'

import routes from '../index'
import type { Caseload } from '../../data/nomisUserRolesApi'
import type { Services } from '../../services'
import HighProfilePrisonerService from '../../services/highProfilePrisonerService'
import routeUrls from '../../services/routeUrls'

jest.mock('@ministryofjustice/hmpps-auth-clients')

export const mockActiveCaseload: Caseload = {
  id: 'MDI',
  name: 'Moorland (HMP & YOI)',
}
export const mockCaseloads: Caseload[] = [mockActiveCaseload]

export const mockUser: Express.User = {
  name: 'FIRST LAST',
  userId: 'id',
  userUuid: '11111111-1111-1111-1111-111111111111',
  token: 'token',
  username: 'user1',
  displayName: 'First Last',
  active: true,
  activeCaseLoadId: 'MDI',
  activeCaseload: mockActiveCaseload,
  caseloads: mockCaseloads,
  authSource: 'NOMIS',
  roles: [userRolePrison, userRoleGlobalSearch, userRoleInactiveBookings, userRoleManageNonAssociations],
}

export const mockNonPrisonUser: Express.User = {
  ...mockUser,
  roles: [],
}

export const mockReadOnlyUser: Express.User = {
  ...mockUser,
  roles: [userRolePrison],
}

export const mockUserWithoutGlobalSearch: Express.User = {
  ...mockUser,
  roles: [userRolePrison, userRoleManageNonAssociations],
}

export const mockUserWithGlobalSearch: Express.User = {
  ...mockUser,
  roles: [userRolePrison, userRoleGlobalSearch, userRoleManageNonAssociations],
}

export const mockUserWithInactiveBookings: Express.User = {
  ...mockUser,
  roles: [userRolePrison, userRoleInactiveBookings, userRoleManageNonAssociations],
}

function appSetup(services: Services, production: boolean, userSupplier: () => Express.User): Express {
  const app = express()

  nunjucksSetup(app, services)
  app.use(cookieSession({ keys: [''] }))
  app.use((req, res, next) => {
    req.id = randomUUID()

    // NB: in reality, req.user != res.locals.user
    req.user = userSupplier()
    res.locals.user = { ...req.user }

    next()
  })
  app.use(express.json())
  app.use(express.urlencoded({ extended: true }))

  app.use(userPermissions())
  app.use(setUpHealthChecks(applicationInfo()))
  app.use(breadcrumbs())
  app.use(routes(services))

  app.use((req, res, next) => next(new NotFound()))
  app.use(errorHandler(production))

  return app
}

/** System token returned by the mocked HMPPS Auth client */
export const mockSystemToken = 'test-system-token'

export function appWithAllRoutes({
  production = false,
  services = {},
  userSupplier = () => mockUser,
}: {
  production?: boolean
  services?: Partial<Services>
  userSupplier?: () => Express.User
}): Express {
  // eslint-disable-next-line no-param-reassign
  services.routeUrls = routeUrls
  // eslint-disable-next-line no-param-reassign
  services.highProfilePrisonerService ??= new HighProfilePrisonerService({
    checkHighProfilePrisonerStatuses: async () => new Set(),
  })
  // eslint-disable-next-line no-param-reassign
  services.hmppsAuthClient = new AuthenticationClient(undefined, undefined, undefined) // NB: this class is mocked
  ;(services.hmppsAuthClient.getToken as jest.Mock).mockResolvedValue(mockSystemToken)
  return appSetup(services as Services, production, userSupplier)
}
