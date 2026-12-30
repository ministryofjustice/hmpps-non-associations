import type ManageUsersApiClient from '../manageUsersApiClient'
import type { PrisonUser } from '../manageUsersApiClient'

export const staffMary: PrisonUser = {
  username: 'ABC12A',
  firstName: 'MARY',
  lastName: 'JOHNSON',
}

export const staffMark: PrisonUser = {
  username: 'CDE87S',
  firstName: 'MARK',
  lastName: 'SIMMONS',
}

export const staffBarry: PrisonUser = {
  username: 'LEV79N',
  firstName: 'BARRY',
  lastName: 'HARRISON',
}

/** Like the real API, leaves out usernames that do not belong to prison staff */
export const mockGetPrisonUsersByUsernames: ManageUsersApiClient['getPrisonUsersByUsernames'] = (
  _systemToken,
  usernames,
) => {
  const users = [staffMary, staffMark, staffBarry].filter(staff => usernames.includes(staff.username))
  return Promise.resolve(Object.fromEntries(users.map(user => [user.username, user])))
}
