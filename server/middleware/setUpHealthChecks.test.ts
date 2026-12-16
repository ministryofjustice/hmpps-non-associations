import { endpointHealthComponent } from '@ministryofjustice/hmpps-monitoring'

import applicationInfo from '../applicationInfo'
import config from '../config'
import setUpHealthChecks from './setUpHealthChecks'

jest.mock('@ministryofjustice/hmpps-monitoring', () => ({
  endpointHealthComponent: jest.fn(),
  monitoringMiddleware: jest.fn(() => ({ health: jest.fn(), info: jest.fn(), ping: jest.fn() })),
}))

describe('setUpHealthChecks', () => {
  const wasEnabled = config.features.highProfilePrisonersEnabled

  afterEach(() => {
    config.features.highProfilePrisonersEnabled = wasEnabled
    jest.clearAllMocks()
  })

  function checkedApis(): string[] {
    setUpHealthChecks(applicationInfo())
    return (endpointHealthComponent as jest.Mock).mock.calls.map(([, name]) => name)
  }

  it('checks every API when the high-profile prisoner check is on', () => {
    config.features.highProfilePrisonersEnabled = true
    expect(checkedApis()).toEqual(Object.keys(config.apis))
  })

  it('does not check the Permissions API when the high-profile prisoner check is off', () => {
    config.features.highProfilePrisonersEnabled = false
    expect(checkedApis()).toEqual(Object.keys(config.apis).filter(name => name !== 'permissions'))
  })
})
