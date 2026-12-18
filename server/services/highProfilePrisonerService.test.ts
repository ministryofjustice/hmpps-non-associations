import config from '../config'
import { outsidePrisonId, transferPrisonId } from '../data/constants'
import { mockNonAssociationsList } from '../data/testData/nonAssociationsApi'
import {
  andrewBrown,
  davidJones,
  fredMills,
  joePeters,
  maxClarke,
  mockMovePrisoner,
  nathanLost,
  walterSmith,
} from '../data/testData/offenderSearch'
import HighProfilePrisonerService from './highProfilePrisonerService'

describe('HighProfilePrisonerService', () => {
  const checkHighProfilePrisonerStatuses = jest.fn<Promise<Set<string>>, [string[]]>()
  const service = new HighProfilePrisonerService({ checkHighProfilePrisonerStatuses })
  const user = {
    username: 'user1',
    caseloads: [
      { id: 'MDI', name: 'Moorland (HMP & YOI)' },
      { id: 'WWI', name: 'Wandsworth (HMP)' },
    ],
  } as Express.User

  const hidden = { prisonId: 'Restricted', prisonName: 'Restricted', cellLocation: 'Restricted' }
  const wasEnabled = config.features.highProfilePrisonersEnabled

  beforeEach(() => {
    config.features.highProfilePrisonersEnabled = true
    checkHighProfilePrisonerStatuses.mockResolvedValue(new Set())
  })

  afterEach(() => {
    config.features.highProfilePrisonersEnabled = wasEnabled
    jest.resetAllMocks()
  })

  describe('hideRestrictedDetails', () => {
    it('hides establishment and location of high-profile prisoners only, keeping name, number and order', async () => {
      checkHighProfilePrisonerStatuses.mockResolvedValue(new Set([walterSmith.prisonerNumber]))

      const result = await service.hideRestrictedDetails([davidJones, walterSmith, andrewBrown], user)

      expect(result).toEqual([davidJones, { ...walterSmith, ...hidden }, andrewBrown])
    })

    it('only checks prisoners who are in a prison outside the user’s caseloads', async () => {
      const inOtherCaseload = mockMovePrisoner(fredMills, 'WWI')

      await service.hideRestrictedDetails(
        [davidJones, inOtherCaseload, andrewBrown, maxClarke, joePeters, nathanLost],
        user,
      )

      expect(checkHighProfilePrisonerStatuses).toHaveBeenCalledTimes(1)
      expect(checkHighProfilePrisonerStatuses).toHaveBeenCalledWith([andrewBrown.prisonerNumber])
    })

    it('checks each prisoner once when they appear more than once', async () => {
      checkHighProfilePrisonerStatuses.mockResolvedValue(new Set([andrewBrown.prisonerNumber]))

      const result = await service.hideRestrictedDetails([andrewBrown, andrewBrown], user)

      expect(checkHighProfilePrisonerStatuses).toHaveBeenCalledWith([andrewBrown.prisonerNumber])
      expect(result).toEqual([
        { ...andrewBrown, ...hidden },
        { ...andrewBrown, ...hidden },
      ])
    })

    it('does not call the Permissions API when there is nobody to check', async () => {
      expect(await service.hideRestrictedDetails([davidJones], user)).toEqual([davidJones])
      expect(checkHighProfilePrisonerStatuses).not.toHaveBeenCalled()
    })

    it('hides details of everyone outside the user’s caseloads when the check fails', async () => {
      checkHighProfilePrisonerStatuses.mockRejectedValue(new Error('Permissions API unavailable'))

      const result = await service.hideRestrictedDetails([davidJones, andrewBrown, walterSmith, joePeters], user)

      expect(result).toEqual([davidJones, { ...andrewBrown, ...hidden }, { ...walterSmith, ...hidden }, joePeters])
    })

    it('hides nothing while the check is switched off', async () => {
      config.features.highProfilePrisonersEnabled = false

      expect(await service.hideRestrictedDetails([andrewBrown], user)).toEqual([andrewBrown])
      expect(checkHighProfilePrisonerStatuses).not.toHaveBeenCalled()
    })
  })

  describe('hideRestrictedDetailsInList', () => {
    const keyPrisonerOutsideCaseloads = mockMovePrisoner(davidJones, 'LEI', 'Leeds (HMP)')

    it('hides details of the other prisoner and keeps the key prisoner’s prison if it is in the user’s caseloads', async () => {
      checkHighProfilePrisonerStatuses.mockResolvedValue(new Set([walterSmith.prisonerNumber]))
      const list = mockNonAssociationsList(davidJones, [{ prisoner: fredMills }, { prisoner: walterSmith }])

      const result = await service.hideRestrictedDetailsInList(list, davidJones, user)

      expect(result.prisonId).toEqual('MDI')
      expect(result.nonAssociations[0]).toEqual(list.nonAssociations[0])
      expect(result.nonAssociations[1]).toEqual({
        ...list.nonAssociations[1],
        otherPrisonerDetails: expect.objectContaining({ prisonerNumber: walterSmith.prisonerNumber, ...hidden }),
      })
    })

    it('removes the key prisoner’s prison if it is outside the user’s caseloads and the other prisoner is restricted', async () => {
      checkHighProfilePrisonerStatuses.mockResolvedValue(new Set([andrewBrown.prisonerNumber]))
      const list = mockNonAssociationsList(keyPrisonerOutsideCaseloads, [{ prisoner: andrewBrown }])

      const result = await service.hideRestrictedDetailsInList(list, keyPrisonerOutsideCaseloads, user)

      expect(result.prisonId).toBeUndefined()
      expect(JSON.stringify(result)).not.toContain('LEI')
      expect(JSON.stringify(result)).not.toContain('Leeds')
    })

    it('removes the key prisoner’s prison if they are restricted', async () => {
      const list = mockNonAssociationsList(keyPrisonerOutsideCaseloads, [{ prisoner: andrewBrown }])

      const result = await service.hideRestrictedDetailsInList(
        list,
        { ...keyPrisonerOutsideCaseloads, ...hidden },
        user,
      )

      expect(result.prisonId).toBeUndefined()
      expect(result.nonAssociations).toEqual(list.nonAssociations)
    })

    it('uses the prison that was checked if the key prisoner moved before the list was loaded', async () => {
      const list = mockNonAssociationsList(keyPrisonerOutsideCaseloads, [{ prisoner: andrewBrown }])

      const result = await service.hideRestrictedDetailsInList(list, davidJones, user)

      expect(list.prisonId).toEqual('LEI')
      expect(result.prisonId).toEqual('MDI')
    })

    it.each([transferPrisonId, outsidePrisonId, 'LEI'])(
      'does not change the list if nobody is restricted and the key prisoner’s prison is %s',
      async prisonId => {
        const keyPrisoner = mockMovePrisoner(davidJones, prisonId)
        const list = mockNonAssociationsList(keyPrisoner, [{ prisoner: andrewBrown }, { prisoner: joePeters }])

        expect(await service.hideRestrictedDetailsInList(list, keyPrisoner, user)).toEqual(list)
      },
    )
  })
})
