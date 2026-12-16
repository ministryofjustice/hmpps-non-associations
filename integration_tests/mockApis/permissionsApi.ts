import type { SuperAgentRequest } from 'superagent'

import { stubFor } from './wiremock'

export default {
  stubPermissionsApiPing(): SuperAgentRequest {
    return stubFor({
      request: {
        method: 'GET',
        urlPath: '/permissionsApi/health/ping',
      },
      response: {
        status: 200,
        headers: { 'Content-Type': 'application/json;charset=UTF-8' },
        jsonBody: { status: 'UP' },
      },
    })
  },

  /**
   * Stub which prisoners are high-profile, by default none are
   */
  stubHighProfilePrisoners({ highProfilePrisoners = [] }: { highProfilePrisoners?: string[] } = {}): SuperAgentRequest {
    return stubFor({
      request: {
        method: 'POST',
        urlPath: '/permissionsApi/api/high-profile-prisoners',
      },
      response: {
        status: 200,
        headers: { 'Content-Type': 'application/json;charset=UTF-8' },
        jsonBody: { highProfilePrisoners },
      },
    })
  },
}
