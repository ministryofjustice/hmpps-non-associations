import nock from 'nock'

import config from '../config'
import ManageUsersApiClient from './manageUsersApiClient'
import { staffMary } from './testData/manageUsers'

const token = { access_token: 'token-1', expires_in: 300 }

describe('manageUsersApiClient', () => {
  let fakeManageUsersApiClient: nock.Scope
  let manageUsersApiClient: ManageUsersApiClient

  beforeEach(() => {
    fakeManageUsersApiClient = nock(config.apis.manageUsersApi.url)
    manageUsersApiClient = new ManageUsersApiClient()
  })

  afterEach(() => {
    jest.resetAllMocks()
    nock.cleanAll()
  })

  describe('getUser', () => {
    it('should return data from api', async () => {
      const response = { data: 'data' }

      fakeManageUsersApiClient
        .get('/users/me')
        .matchHeader('authorization', `Bearer ${token.access_token}`)
        .reply(200, response)

      const output = await manageUsersApiClient.getUser(token.access_token)
      expect(output).toEqual(response)
    })
  })

  describe('getPrisonUsersByUsernames', () => {
    const systemToken = 'system-token'

    it('returns the prison users that were found', async () => {
      const response = { ABC12A: staffMary }
      fakeManageUsersApiClient
        .post('/prisonusers/find-by-usernames', ['ABC12A', 'UNKNOWN'])
        .matchHeader('authorization', `Bearer ${systemToken}`)
        .reply(200, response)

      const output = await manageUsersApiClient.getPrisonUsersByUsernames(systemToken, ['ABC12A', 'UNKNOWN'])
      expect(output).toEqual(response)
    })

    it('tries again after a brief fault', async () => {
      const response = { MARY_GEN: { username: 'MARY_GEN', firstName: 'Mary', lastName: 'Smith' } }
      fakeManageUsersApiClient.post('/prisonusers/find-by-usernames').reply(503)
      fakeManageUsersApiClient.post('/prisonusers/find-by-usernames').reply(200, response)

      await expect(manageUsersApiClient.getPrisonUsersByUsernames(systemToken, ['MARY_GEN'])).resolves.toEqual(response)
    })

    it.each([403, 404, 500])('throws when the API responds with %s', async status => {
      fakeManageUsersApiClient.post('/prisonusers/find-by-usernames').times(3).reply(status)

      await expect(manageUsersApiClient.getPrisonUsersByUsernames(systemToken, ['ABC12A'])).rejects.toThrow()
    })
  })
})
