import { staffMary, staffMark, staffBarry } from '../../server/data/testData/manageUsers'
import { stubFor } from './wiremock'

const stubUser = (name: string = 'john smith') =>
  stubFor({
    request: {
      method: 'GET',
      urlPath: '/manage-users-api/users/me',
    },
    response: {
      status: 200,
      headers: {
        'Content-Type': 'application/json;charset=UTF-8',
      },
      jsonBody: {
        staffId: 231232,
        username: 'USER1',
        active: true,
        name,
      },
    },
  })

/**
 * Stub looking up all 3 mock staff by username
 */
const stubStaff = () =>
  stubFor({
    request: {
      method: 'POST',
      urlPath: '/manage-users-api/prisonusers/find-by-usernames',
    },
    response: {
      status: 200,
      headers: {
        'Content-Type': 'application/json;charset=UTF-8',
      },
      jsonBody: Object.fromEntries([staffMary, staffMark, staffBarry].map(staff => [staff.username, staff])),
    },
  })

const ping = () =>
  stubFor({
    request: {
      method: 'GET',
      urlPath: '/manage-users-api/health/ping',
    },
    response: {
      status: 200,
    },
  })

export default {
  stubManageUser: stubUser,
  stubManageUsersGetStaff: stubStaff,
  stubManageUsersPing: ping,
}
