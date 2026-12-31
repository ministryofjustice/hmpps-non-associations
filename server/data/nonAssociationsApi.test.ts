import type {
  NonAssociationsList,
  NonAssociationsListItem,
  ClosedNonAssociationsListItem,
  ClosedNonAssociation,
} from '@ministryofjustice/hmpps-non-associations-api'
import { sortByOptions, sortDirectionOptions } from '@ministryofjustice/hmpps-non-associations-api'

import { transferPrisonId, outsidePrisonId } from './constants'
import {
  lookupStaffInNonAssociation,
  lookupStaffInNonAssociations,
  clearStaffNameCache,
  groupListByLocation,
  sortList,
} from './nonAssociationsApi'
import type { NonAssociationGroups } from './nonAssociationsApi'
import ManageUsersApiClient from './manageUsersApiClient'
import {
  davidJones0NonAssociations,
  davidJones1OpenNonAssociation,
  davidJones1ClosedNonAssociation,
  davidJones2OpenNonAssociations,
  davidJones2ClosedNonAssociations,
  mockNonAssociation,
  mockNonAssociationsList,
} from './testData/nonAssociationsApi'
import {
  davidJones,
  fredMills,
  andrewBrown,
  walterSmith,
  maxClarke,
  joePeters,
  nathanLost,
} from './testData/offenderSearch'
import { mockGetPrisonUsersByUsernames } from './testData/manageUsers'
import { mockRestClientError } from './testData/restClientError'

jest.mock('./manageUsersApiClient')

describe('Non-associations API REST client', () => {
  describe('staff member lookups', () => {
    const systemToken = 'test-system-token'
    let manageUsersApi: jest.Mocked<ManageUsersApiClient>

    beforeAll(() => {
      manageUsersApi = ManageUsersApiClient.prototype as jest.Mocked<ManageUsersApiClient>
    })

    beforeEach(() => {
      clearStaffNameCache()
    })

    afterEach(() => {
      manageUsersApi.getPrisonUsersByUsernames.mockReset()
    })

    describe('of non-associations', () => {
      it('works for open non-associations', async () => {
        const nonAssociation = mockNonAssociation(davidJones.prisonerNumber, fredMills.prisonerNumber)
        manageUsersApi.getPrisonUsersByUsernames.mockImplementation(mockGetPrisonUsersByUsernames)
        const processedNonAssociation = await lookupStaffInNonAssociation(manageUsersApi, systemToken, nonAssociation)
        expect(manageUsersApi.getPrisonUsersByUsernames).toHaveBeenCalledTimes(1)
        // authorisedBy was free text, not looked up
        expect(processedNonAssociation.authorisedBy).toEqual('Someone from security')
        expect(processedNonAssociation.updatedBy).toEqual('Mark Simmons')
        expect(processedNonAssociation.closedBy).toBeNull()
      })

      it('works for closed non-associations', async () => {
        const nonAssociation = mockNonAssociation(davidJones.prisonerNumber, fredMills.prisonerNumber, true)
        manageUsersApi.getPrisonUsersByUsernames.mockImplementation(mockGetPrisonUsersByUsernames)
        const processedNonAssociation = await lookupStaffInNonAssociation(manageUsersApi, systemToken, nonAssociation)
        expect(manageUsersApi.getPrisonUsersByUsernames).toHaveBeenCalledTimes(1)
        // authorisedBy was free text, not looked up
        expect(processedNonAssociation.authorisedBy).toEqual('Someone from security')
        expect(processedNonAssociation.updatedBy).toEqual('Mark Simmons')
        expect(processedNonAssociation.closedBy).toEqual('Mary Johnson')
      })

      it('works for system users', async () => {
        const nonAssociation: ClosedNonAssociation = {
          ...mockNonAssociation(davidJones.prisonerNumber, fredMills.prisonerNumber, true),
          authorisedBy: 'NON_ASSOCIATIONS_API',
          updatedBy: 'NON_ASSOCIATIONS_API',
          closedBy: 'NON_ASSOCIATIONS_API',
        }
        const processedNonAssociation = await lookupStaffInNonAssociation(manageUsersApi, systemToken, nonAssociation)
        expect(manageUsersApi.getPrisonUsersByUsernames).not.toHaveBeenCalled()
        // authorisedBy was free text, not looked up
        expect(processedNonAssociation.authorisedBy).toEqual('NON_ASSOCIATIONS_API')
        expect(processedNonAssociation.updatedBy).toEqual('System')
        expect(processedNonAssociation.closedBy).toEqual('System')
      })
    })

    describe('of non-association lists', () => {
      it('works for open non-associations', async () => {
        manageUsersApi.getPrisonUsersByUsernames.mockImplementation(mockGetPrisonUsersByUsernames)
        const processedNonAssociations = await lookupStaffInNonAssociations(
          manageUsersApi,
          systemToken,
          davidJones2OpenNonAssociations,
        )
        expect(manageUsersApi.getPrisonUsersByUsernames).toHaveBeenCalledTimes(1)
        // authorisedBy was free text, not looked up
        expect(processedNonAssociations.nonAssociations[0].authorisedBy).toEqual('abc12a')
        expect(processedNonAssociations.nonAssociations[0].updatedBy).toEqual('Mary Johnson')
        expect(processedNonAssociations.nonAssociations[0].closedBy).toBeNull()
        // authorisedBy was free text, not looked up
        expect(processedNonAssociations.nonAssociations[1].authorisedBy).toEqual('cde87s')
        expect(processedNonAssociations.nonAssociations[1].updatedBy).toEqual('Mark Simmons')
        expect(processedNonAssociations.nonAssociations[1].closedBy).toBeNull()
      })

      it('works for closed non-associations', async () => {
        manageUsersApi.getPrisonUsersByUsernames.mockImplementation(mockGetPrisonUsersByUsernames)
        const processedNonAssociations = await lookupStaffInNonAssociations(
          manageUsersApi,
          systemToken,
          davidJones2ClosedNonAssociations,
        )
        expect(manageUsersApi.getPrisonUsersByUsernames).toHaveBeenCalledTimes(1)
        // authorisedBy was free text, not looked up
        expect(processedNonAssociations.nonAssociations[0].authorisedBy).toEqual('abc12a')
        expect(processedNonAssociations.nonAssociations[0].updatedBy).toEqual('Mary Johnson')
        expect(processedNonAssociations.nonAssociations[0].closedBy).toEqual('Barry Harrison')
        // authorisedBy was free text, not looked up
        expect(processedNonAssociations.nonAssociations[1].authorisedBy).toEqual('cde87s')
        expect(processedNonAssociations.nonAssociations[1].updatedBy).toEqual('Mark Simmons')
        expect(processedNonAssociations.nonAssociations[1].closedBy).toEqual('Barry Harrison')
      })

      it('works for system users', async () => {
        const nonAssociationsList: NonAssociationsList = {
          ...davidJones1OpenNonAssociation,
          nonAssociations: davidJones1OpenNonAssociation.nonAssociations.map(nonAssociation => {
            return {
              ...nonAssociation,
              authorisedBy: 'NON_ASSOCIATIONS_API',
              updatedBy: 'NON_ASSOCIATIONS_API',
              isClosed: true,
              closedBy: 'NON_ASSOCIATIONS_API',
              closedReason: 'PROBLEM SOLVED',
              closedAt: new Date('2023-07-26T12:34:56'),
            }
          }),
        }
        const processedNonAssociations = await lookupStaffInNonAssociations(
          manageUsersApi,
          systemToken,
          nonAssociationsList,
        )
        expect(manageUsersApi.getPrisonUsersByUsernames).not.toHaveBeenCalled()
        // authorisedBy was free text, not looked up
        expect(processedNonAssociations.nonAssociations[0].authorisedBy).toEqual('NON_ASSOCIATIONS_API')
        expect(processedNonAssociations.nonAssociations[0].updatedBy).toEqual('System')
        expect(processedNonAssociations.nonAssociations[0].closedBy).toEqual('System')
      })
    })

    describe('caching', () => {
      it('remembers names between lookups', async () => {
        const nonAssociation = mockNonAssociation(davidJones.prisonerNumber, fredMills.prisonerNumber, true)
        manageUsersApi.getPrisonUsersByUsernames.mockImplementation(mockGetPrisonUsersByUsernames)
        await lookupStaffInNonAssociation(manageUsersApi, systemToken, nonAssociation)
        const processedNonAssociation = await lookupStaffInNonAssociation(manageUsersApi, systemToken, nonAssociation)
        expect(manageUsersApi.getPrisonUsersByUsernames).toHaveBeenCalledTimes(1)
        expect(processedNonAssociation.updatedBy).toEqual('Mark Simmons')
        expect(processedNonAssociation.closedBy).toEqual('Mary Johnson')
      })

      it('only looks up names that are not already remembered', async () => {
        manageUsersApi.getPrisonUsersByUsernames.mockImplementation(mockGetPrisonUsersByUsernames)
        const open = mockNonAssociation(davidJones.prisonerNumber, fredMills.prisonerNumber)
        await lookupStaffInNonAssociation(manageUsersApi, systemToken, open)
        expect(manageUsersApi.getPrisonUsersByUsernames).toHaveBeenLastCalledWith(systemToken, ['CDE87S'])

        const closed = mockNonAssociation(davidJones.prisonerNumber, fredMills.prisonerNumber, true)
        const processedNonAssociation = await lookupStaffInNonAssociation(manageUsersApi, systemToken, closed)
        expect(manageUsersApi.getPrisonUsersByUsernames).toHaveBeenLastCalledWith(systemToken, ['ABC12A'])
        expect(processedNonAssociation.updatedBy).toEqual('Mark Simmons')
        expect(processedNonAssociation.closedBy).toEqual('Mary Johnson')
      })

      it('looks names up again after an hour', async () => {
        jest.useFakeTimers({ now: new Date('2026-12-30T12:00:00Z') })
        try {
          const nonAssociation = mockNonAssociation(davidJones.prisonerNumber, fredMills.prisonerNumber)
          manageUsersApi.getPrisonUsersByUsernames.mockImplementation(mockGetPrisonUsersByUsernames)
          await lookupStaffInNonAssociation(manageUsersApi, systemToken, nonAssociation)

          jest.setSystemTime(new Date('2026-12-30T12:59:59Z'))
          await lookupStaffInNonAssociation(manageUsersApi, systemToken, nonAssociation)
          expect(manageUsersApi.getPrisonUsersByUsernames).toHaveBeenCalledTimes(1)

          jest.setSystemTime(new Date('2026-12-30T13:00:00Z'))
          await lookupStaffInNonAssociation(manageUsersApi, systemToken, nonAssociation)
          expect(manageUsersApi.getPrisonUsersByUsernames).toHaveBeenCalledTimes(2)
        } finally {
          jest.useRealTimers()
        }
      })

      it('remembers users that were not found', async () => {
        const nonAssociation = {
          ...mockNonAssociation(davidJones.prisonerNumber, fredMills.prisonerNumber),
          updatedBy: 'unknown',
        }
        manageUsersApi.getPrisonUsersByUsernames.mockImplementation(mockGetPrisonUsersByUsernames)
        await lookupStaffInNonAssociation(manageUsersApi, systemToken, nonAssociation)
        const processedNonAssociation = await lookupStaffInNonAssociation(manageUsersApi, systemToken, nonAssociation)
        expect(manageUsersApi.getPrisonUsersByUsernames).toHaveBeenCalledTimes(1)
        expect(processedNonAssociation.updatedBy).toEqual('unknown')
      })

      it.each([403, 404, 500])('does not remember anyone as missing when the lookup fails with %s', async status => {
        const nonAssociation = mockNonAssociation(davidJones.prisonerNumber, fredMills.prisonerNumber)
        manageUsersApi.getPrisonUsersByUsernames.mockRejectedValueOnce(mockRestClientError(status))
        let processedNonAssociation = await lookupStaffInNonAssociation(manageUsersApi, systemToken, nonAssociation)
        expect(processedNonAssociation.updatedBy).toEqual('cde87s')

        manageUsersApi.getPrisonUsersByUsernames.mockImplementation(mockGetPrisonUsersByUsernames)
        processedNonAssociation = await lookupStaffInNonAssociation(manageUsersApi, systemToken, nonAssociation)
        expect(manageUsersApi.getPrisonUsersByUsernames).toHaveBeenCalledTimes(2)
        expect(processedNonAssociation.updatedBy).toEqual('Mark Simmons')
      })
    })

    describe('of long lists', () => {
      /** A list in which every non-association was last updated by a different member of staff */
      function listUpdatedBy(staffCount: number): NonAssociationsList {
        const list = mockNonAssociationsList(davidJones, [{ prisoner: fredMills }])
        const [nonAssociation] = list.nonAssociations
        return {
          ...list,
          nonAssociations: Array.from({ length: staffCount }, (_, index) => ({
            ...nonAssociation,
            updatedBy: `staff${index}`,
          })) as NonAssociationsList['nonAssociations'],
        }
      }

      const findEveryone = async (_token: string, usernames: string[]) =>
        Object.fromEntries(
          usernames.map(username => [username, { username, firstName: 'STAFF', lastName: username.slice(5) }]),
        )

      const batchSizes = () =>
        manageUsersApi.getPrisonUsersByUsernames.mock.calls.map(([, usernames]) => usernames.length)

      it.each([
        { staffCount: 500, expected: [500] },
        { staffCount: 501, expected: [500, 1] },
        { staffCount: 1201, expected: [500, 500, 201] },
      ])('looks up $staffCount staff in batches of at most 500', async ({ staffCount, expected }) => {
        manageUsersApi.getPrisonUsersByUsernames.mockImplementation(findEveryone)
        const { nonAssociations } = await lookupStaffInNonAssociations(
          manageUsersApi,
          systemToken,
          listUpdatedBy(staffCount),
        )
        expect(batchSizes()).toEqual(expected)
        expect(nonAssociations.map(({ updatedBy }) => updatedBy)).toEqual(
          Array.from({ length: staffCount }, (_, index) => `Staff ${index}`),
        )
      })

      it('keeps the names from batches that succeed and only tries the failed batch again', async () => {
        manageUsersApi.getPrisonUsersByUsernames
          .mockImplementationOnce(findEveryone)
          .mockRejectedValueOnce(mockRestClientError(500))
          .mockImplementation(findEveryone)
        const list = listUpdatedBy(1201)

        let { nonAssociations } = await lookupStaffInNonAssociations(manageUsersApi, systemToken, list)
        expect(nonAssociations[0].updatedBy).toEqual('Staff 0')
        expect(nonAssociations[500].updatedBy).toEqual('staff500')
        expect(nonAssociations[999].updatedBy).toEqual('staff999')
        expect(nonAssociations[1000].updatedBy).toEqual('Staff 1000')

        manageUsersApi.getPrisonUsersByUsernames.mockClear()
        ;({ nonAssociations } = await lookupStaffInNonAssociations(manageUsersApi, systemToken, list))
        expect(batchSizes()).toEqual([500])
        expect(nonAssociations[500].updatedBy).toEqual('Staff 500')
      })
    })
  })

  describe('grouping locations of non-association lists', () => {
    function expectNoGroups(groups: NonAssociationGroups) {
      if (groups.type === 'noGroups') {
        expect('same' in groups || 'other' in groups || 'any' in groups || 'outside' in groups).toBeFalsy()
        return
      }

      throw new Error('Not 0 groups')
    }

    function expectThreeGroups(groups: NonAssociationGroups) {
      if (groups.type === 'threeGroups') {
        expect('same' in groups && 'other' in groups && 'outside' in groups).toBeTruthy()

        expect(
          groups.outside.some(
            item =>
              item.otherPrisonerDetails.prisonId !== transferPrisonId &&
              item.otherPrisonerDetails.prisonId !== outsidePrisonId &&
              !!item.otherPrisonerDetails.prisonId,
          ),
        ).toBeFalsy()

        return {
          toHaveLengths({
            sameCount,
            otherCount,
            outsideCount,
          }: {
            sameCount: number
            otherCount: number
            outsideCount: number
          }) {
            expect(groups.same).toHaveLength(sameCount)
            expect(groups.other).toHaveLength(otherCount)
            expect(groups.outside).toHaveLength(outsideCount)

            const samePrisonSet = new Set(groups.same.map(item => item.otherPrisonerDetails.prisonId))
            if (sameCount === 0) {
              expect(samePrisonSet.size).toEqual(0)
            } else {
              expect(samePrisonSet.size).toEqual(1)
            }
          },
        }
      }

      throw new Error('Not 3 groups')
    }

    it('when the key prisoner is in a prison', () => {
      expectNoGroups(groupListByLocation(davidJones0NonAssociations))
      expectThreeGroups(groupListByLocation(davidJones1OpenNonAssociation)).toHaveLengths({
        sameCount: 1,
        otherCount: 0,
        outsideCount: 0,
      })
      expectThreeGroups(groupListByLocation(davidJones1ClosedNonAssociation)).toHaveLengths({
        sameCount: 1,
        otherCount: 0,
        outsideCount: 0,
      })

      expectThreeGroups(groupListByLocation(davidJones2OpenNonAssociations)).toHaveLengths({
        sameCount: 2,
        otherCount: 0,
        outsideCount: 0,
      })
      expectThreeGroups(groupListByLocation(davidJones2ClosedNonAssociations)).toHaveLengths({
        sameCount: 2,
        otherCount: 0,
        outsideCount: 0,
      })

      expectNoGroups(groupListByLocation(mockNonAssociationsList(davidJones, [])))

      let nonAssociations = mockNonAssociationsList(davidJones, [
        { prisoner: fredMills },
        { prisoner: andrewBrown },
        { prisoner: maxClarke },
        { prisoner: joePeters },
      ])
      expectThreeGroups(groupListByLocation(nonAssociations)).toHaveLengths({
        sameCount: 1,
        otherCount: 1,
        outsideCount: 2,
      })

      nonAssociations = mockNonAssociationsList(davidJones, [
        { prisoner: maxClarke },
        { prisoner: andrewBrown },
        { prisoner: fredMills, closed: true },
        { prisoner: joePeters, closed: true },
      ])
      expectThreeGroups(groupListByLocation(nonAssociations)).toHaveLengths({
        sameCount: 1,
        otherCount: 1,
        outsideCount: 2,
      })

      nonAssociations = mockNonAssociationsList(fredMills, [{ prisoner: walterSmith }, { prisoner: andrewBrown }])
      expectThreeGroups(groupListByLocation(nonAssociations)).toHaveLengths({
        sameCount: 0,
        otherCount: 2,
        outsideCount: 0,
      })

      nonAssociations = mockNonAssociationsList(davidJones, [{ prisoner: andrewBrown }, { prisoner: nathanLost }])
      expectThreeGroups(groupListByLocation(nonAssociations)).toHaveLengths({
        sameCount: 0,
        otherCount: 1,
        outsideCount: 1,
      })
    })

    function expectTwoGroups(groups: NonAssociationGroups) {
      if (groups.type === 'twoGroups') {
        expect('any' in groups && 'outside' in groups).toBeTruthy()

        expect(
          groups.outside.some(
            item =>
              item.otherPrisonerDetails.prisonId !== transferPrisonId &&
              item.otherPrisonerDetails.prisonId !== outsidePrisonId &&
              !!item.otherPrisonerDetails.prisonId,
          ),
        ).toBeFalsy()

        return {
          toHaveLengths({ anyPrisonCount, outsideCount }: { anyPrisonCount: number; outsideCount: number }) {
            expect(groups.any).toHaveLength(anyPrisonCount)
            expect(groups.outside).toHaveLength(outsideCount)
          },
        }
      }

      throw new Error('Not 2 groups')
    }

    it('when the key prisoner is being transferred', () => {
      let nonAssociations = mockNonAssociationsList(maxClarke, [])
      expectNoGroups(groupListByLocation(nonAssociations))

      nonAssociations = mockNonAssociationsList(maxClarke, [{ prisoner: davidJones }])
      expectTwoGroups(groupListByLocation(nonAssociations)).toHaveLengths({
        anyPrisonCount: 1,
        outsideCount: 0,
      })

      nonAssociations = mockNonAssociationsList(maxClarke, [
        { prisoner: davidJones },
        { prisoner: joePeters, closed: true },
      ])
      expectTwoGroups(groupListByLocation(nonAssociations)).toHaveLengths({
        anyPrisonCount: 1,
        outsideCount: 1,
      })

      nonAssociations = mockNonAssociationsList(maxClarke, [{ prisoner: joePeters }])
      expectTwoGroups(groupListByLocation(nonAssociations)).toHaveLengths({
        anyPrisonCount: 0,
        outsideCount: 1,
      })

      nonAssociations = mockNonAssociationsList(maxClarke, [{ prisoner: nathanLost }])
      expectTwoGroups(groupListByLocation(nonAssociations)).toHaveLengths({
        anyPrisonCount: 0,
        outsideCount: 1,
      })
    })

    it('when the key prisoner is outside', () => {
      let nonAssociations = mockNonAssociationsList(joePeters, [])
      expectNoGroups(groupListByLocation(nonAssociations))

      nonAssociations = mockNonAssociationsList(joePeters, [
        { prisoner: davidJones, closed: true },
        { prisoner: fredMills },
      ])
      expectTwoGroups(groupListByLocation(nonAssociations)).toHaveLengths({
        anyPrisonCount: 2,
        outsideCount: 0,
      })

      nonAssociations = mockNonAssociationsList(joePeters, [{ prisoner: maxClarke, closed: true }])
      expectTwoGroups(groupListByLocation(nonAssociations)).toHaveLengths({
        anyPrisonCount: 0,
        outsideCount: 1,
      })

      nonAssociations = mockNonAssociationsList(joePeters, [{ prisoner: nathanLost }])
      expectTwoGroups(groupListByLocation(nonAssociations)).toHaveLengths({
        anyPrisonCount: 0,
        outsideCount: 1,
      })
    })

    it('when the key prisoner’s location is unknown', () => {
      let nonAssociations = mockNonAssociationsList(nathanLost, [])
      expectNoGroups(groupListByLocation(nonAssociations))

      nonAssociations = mockNonAssociationsList(nathanLost, [
        { prisoner: davidJones, closed: true },
        { prisoner: fredMills },
      ])
      expectTwoGroups(groupListByLocation(nonAssociations)).toHaveLengths({
        anyPrisonCount: 2,
        outsideCount: 0,
      })

      nonAssociations = mockNonAssociationsList(nathanLost, [{ prisoner: maxClarke, closed: true }])
      expectTwoGroups(groupListByLocation(nonAssociations)).toHaveLengths({
        anyPrisonCount: 0,
        outsideCount: 1,
      })
    })
  })

  describe('sorting non-association lists', () => {
    // David Jones’ non-associations are all in MDI so move one for sort testing:
    const prisons = [
      {
        prisonId: 'MDI',
        prisonName: 'Moorland (HMP)',
      },
      {
        prisonId: 'LEI',
        prisonName: 'Leeds (HMP)',
      },
    ]
    const nonAssociations: ClosedNonAssociationsListItem[] = davidJones2ClosedNonAssociations.nonAssociations.map(
      nonAssociation => {
        const { prisonId, prisonName } = prisons.pop()
        return {
          ...nonAssociation,
          otherPrisonerDetails: {
            ...nonAssociation.otherPrisonerDetails,
            prisonId,
            prisonName,
          },
        }
      },
    )

    describe.each(sortByOptions)('by %s', sort => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const getter = (item: NonAssociationsListItem): any => {
        switch (sort) {
          case 'WHEN_CREATED':
            return item.whenCreated
          case 'WHEN_UPDATED':
            return item.whenUpdated
          case 'WHEN_CLOSED':
            return item.closedAt
          case 'LAST_NAME':
            return item.otherPrisonerDetails.lastName
          case 'FIRST_NAME':
            return item.otherPrisonerDetails.firstName
          case 'PRISONER_NUMBER':
            return item.otherPrisonerDetails.prisonerNumber
          case 'PRISON_ID':
            return item.otherPrisonerDetails.prisonId
          case 'PRISON_NAME':
            return item.otherPrisonerDetails.prisonName
          case 'CELL_LOCATION':
            return item.otherPrisonerDetails.cellLocation
          default:
            throw new Error('Unexpected sort-by')
        }
      }

      describe.each(sortDirectionOptions)('%s', order => {
        it('accepts an empty list', () => {
          const sorted = sortList([], sort, order)
          expect(sorted).toEqual([])
        })

        it('works for longer lists', () => {
          const items = sortList(nonAssociations, sort, order)
          const properties = items.map(getter)
          properties.reduce((first, second) => {
            if (order === 'DESC') {
              expect(first > second).toBeTruthy()
            } else {
              expect(first < second).toBeTruthy()
            }
            return second
          })
        })
      })
    })

    describe('when locations are missing', () => {
      let nonAssociationsWithMissingLocations: ClosedNonAssociationsListItem[]
      beforeEach(() => {
        nonAssociationsWithMissingLocations = [...davidJones2ClosedNonAssociations.nonAssociations]
        nonAssociationsWithMissingLocations[0] = {
          ...nonAssociationsWithMissingLocations[0],
          otherPrisonerDetails: {
            ...nonAssociationsWithMissingLocations[0].otherPrisonerDetails,
            prisonId: undefined,
            prisonName: undefined,
            cellLocation: undefined,
          },
        }
      })

      it('works by prison ID, ascending', () => {
        const sortedValues = sortList(nonAssociationsWithMissingLocations, 'PRISON_ID', 'ASC').map(
          item => item.otherPrisonerDetails.prisonId,
        )
        expect(sortedValues).toStrictEqual([undefined, 'MDI'])
      })

      it('works by prison ID, descending', () => {
        const sortedValues = sortList(nonAssociationsWithMissingLocations, 'PRISON_ID', 'DESC').map(
          item => item.otherPrisonerDetails.prisonId,
        )
        expect(sortedValues).toStrictEqual(['MDI', undefined])
      })

      it('works by prison name, ascending', () => {
        const sortedValues = sortList(nonAssociationsWithMissingLocations, 'PRISON_NAME', 'ASC').map(
          item => item.otherPrisonerDetails.prisonName,
        )
        expect(sortedValues).toStrictEqual([undefined, 'Moorland (HMP)'])
      })

      it('works by prison name, descending', () => {
        const sortedValues = sortList(nonAssociationsWithMissingLocations, 'PRISON_NAME', 'DESC').map(
          item => item.otherPrisonerDetails.prisonName,
        )
        expect(sortedValues).toStrictEqual(['Moorland (HMP)', undefined])
      })

      it('works by cell location, ascending', () => {
        const sortedValues = sortList(nonAssociationsWithMissingLocations, 'CELL_LOCATION', 'ASC').map(
          item => item.otherPrisonerDetails.cellLocation,
        )
        expect(sortedValues).toStrictEqual([undefined, '1-1-003'])
      })

      it('works by cell location, descending', () => {
        const sortedValues = sortList(nonAssociationsWithMissingLocations, 'CELL_LOCATION', 'DESC').map(
          item => item.otherPrisonerDetails.cellLocation,
        )
        expect(sortedValues).toStrictEqual(['1-1-003', undefined])
      })
    })
  })
})
