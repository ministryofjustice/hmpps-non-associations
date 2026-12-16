import { AuditServiceFactory } from '@ministryofjustice/hmpps-audit-client'
import { PermissionsService } from '@ministryofjustice/hmpps-prison-permissions-lib'

import config from '../config'
import logger from '../../logger'
import { dataAccess } from '../data'
import HighProfilePrisonerService from './highProfilePrisonerService'
import routeUrls from './routeUrls'
import UserService from './userService'

export const services = () => {
  const { hmppsAuthClient, manageUsersApiClient, frontendComponentsClient, applicationInfo } = dataAccess()

  const userService = new UserService(manageUsersApiClient)
  const auditService = AuditServiceFactory.createInstance(config.sqs.audit, logger)
  const permissionsService = PermissionsService.create({
    permissionsConfig: config.features.highProfilePrisonersEnabled ? config.apis.permissions : undefined,
    prisonerSearchConfig: config.apis.offenderSearchApi,
    authenticationClient: hmppsAuthClient,
    logger,
  })
  const highProfilePrisonerService = new HighProfilePrisonerService(permissionsService)

  return {
    applicationInfo,
    userService,
    auditService,
    highProfilePrisonerService,
    routeUrls,
    frontendComponentsClient,
    hmppsAuthClient,
  }
}

export type Services = ReturnType<typeof services>
