import type { Express } from 'express'
import request from 'supertest'

import config from '../config'
import ManageUsersApiClient from '../data/manageUsersApiClient'
import { NonAssociationsApi } from '../data/nonAssociationsApi'
import { OffenderSearchClient, type OffenderSearchResult } from '../data/offenderSearch'
import { mockNonAssociation, mockNonAssociationsList } from '../data/testData/nonAssociationsApi'
import { andrewBrown, davidJones, fredMills, mockMovePrisoner, walterSmith } from '../data/testData/offenderSearch'
import HighProfilePrisonerService from '../services/highProfilePrisonerService'
import routeUrls from '../services/routeUrls'
import { appWithAllRoutes } from './testutils/appSetup'

jest.mock('@ministryofjustice/hmpps-non-associations-api', () => {
  // ensures that constants are preserved
  type Module = typeof import('@ministryofjustice/hmpps-non-associations-api')
  const realModule = jest.requireActual<Module>('@ministryofjustice/hmpps-non-associations-api')
  const mockedModule = jest.createMockFromModule<Module>('@ministryofjustice/hmpps-non-associations-api')
  return { __esModule: true, ...realModule, NonAssociationsApi: mockedModule.NonAssociationsApi }
})
jest.mock('../data/offenderSearch', () => {
  // ensures that constants and functions are preserved
  type Module = typeof import('../data/offenderSearch')
  const realModule = jest.requireActual<Module>('../data/offenderSearch')
  const mockedModule = jest.createMockFromModule<Module>('../data/offenderSearch')
  return { __esModule: true, ...realModule, OffenderSearchClient: mockedModule.OffenderSearchClient }
})
jest.mock('../data/manageUsersApiClient')

/** User only has Moorland in their caseloads; Walter Smith is high-profile and is in Brixton */
describe('High-profile prisoners outside the user’s caseloads', () => {
  const highProfile = walterSmith
  const wasEnabled = config.features.highProfilePrisonersEnabled

  let app: Express
  let nonAssociationsApi: jest.Mocked<NonAssociationsApi>
  let offenderSearchClient: jest.Mocked<OffenderSearchClient>

  beforeEach(() => {
    config.features.highProfilePrisonersEnabled = true
    app = appWithAllRoutes({
      services: {
        highProfilePrisonerService: new HighProfilePrisonerService({
          checkHighProfilePrisonerStatuses: async prisonerNumbers =>
            new Set(prisonerNumbers.filter(prisonerNumber => prisonerNumber === highProfile.prisonerNumber)),
        }),
      },
    })

    nonAssociationsApi = NonAssociationsApi.prototype as jest.Mocked<NonAssociationsApi>
    offenderSearchClient = OffenderSearchClient.prototype as jest.Mocked<OffenderSearchClient>
    const manageUsersApi = ManageUsersApiClient.prototype as jest.Mocked<ManageUsersApiClient>
    manageUsersApi.getPrisonUsersByUsernames.mockResolvedValue({})
  })

  afterEach(() => {
    config.features.highProfilePrisonersEnabled = wasEnabled
    jest.resetAllMocks()
  })

  function mockPrisoners(...prisoners: OffenderSearchResult[]): void {
    offenderSearchClient.getPrisoner.mockImplementation(async prisonerNumber =>
      prisoners.find(prisoner => prisoner.prisonerNumber === prisonerNumber),
    )
  }

  function expectHidden(res: request.Response): void {
    expect(res.text).toContain('Smith, Walter')
    expect(res.text).toContain(highProfile.prisonerNumber)
    expect(res.text).toContain('Restricted')
    expect(res.text).not.toContain(highProfile.prisonId)
    expect(res.text).not.toContain(highProfile.prisonName)
    expect(res.text).not.toContain(highProfile.cellLocation)
    expect(res.text).not.toContain(`/prisoner/${highProfile.prisonerNumber}/photo.jpeg`)
  }

  it('hides establishment and location in search results but allows selecting the prisoner', () => {
    mockPrisoners(davidJones)
    offenderSearchClient.searchGlobally.mockResolvedValueOnce({
      content: [highProfile, andrewBrown],
      totalElements: 2,
    })
    nonAssociationsApi.listNonAssociationsBetween.mockResolvedValueOnce([])

    return request(app)
      .get(routeUrls.prisonerSearch(davidJones.prisonerNumber))
      .query({ scope: 'global', q: 'Smith', formId: 'search', page: '1' })
      .expect(200)
      .expect(res => {
        expectHidden(res)
        expect(res.text).toContain(routeUrls.add(davidJones.prisonerNumber, highProfile.prisonerNumber))
        // not high-profile
        expect(res.text).toContain(andrewBrown.prisonName)
        expect(res.text).toContain(andrewBrown.cellLocation)
      })
  })

  it.each([
    { scenario: 'other', key: davidJones, other: highProfile },
    { scenario: 'key', key: highProfile, other: davidJones },
  ])('hides location of $scenario prisoner when viewing a non-association but allows changes', ({ key, other }) => {
    const nonAssociation = mockNonAssociation(key.prisonerNumber, other.prisonerNumber)
    mockPrisoners(davidJones, highProfile)
    nonAssociationsApi.getNonAssociation.mockResolvedValueOnce(nonAssociation)

    return request(app)
      .get(routeUrls.view(key.prisonerNumber, nonAssociation.id))
      .expect(200)
      .expect(res => {
        expectHidden(res)
        expect(res.text).toContain(davidJones.cellLocation)
        expect(res.text).toContain(routeUrls.update(key.prisonerNumber, nonAssociation.id))
        expect(res.text).toContain(routeUrls.close(key.prisonerNumber, nonAssociation.id))
      })
  })

  describe('in a list of non-associations', () => {
    it('hides establishment but keeps the groups when the key prisoner is in the user’s caseloads', () => {
      mockPrisoners(davidJones)
      nonAssociationsApi.listNonAssociations.mockResolvedValueOnce(
        mockNonAssociationsList(davidJones, [{ prisoner: fredMills }, { prisoner: highProfile }]),
      )

      return request(app)
        .get(routeUrls.list(davidJones.prisonerNumber))
        .expect(200)
        .expect(res => {
          expectHidden(res)
          expect(res.text).toContain('Moorland (HMP)</h2>')
          expect(res.text).toContain('Other establishments')
          expect(res.text).toContain(fredMills.cellLocation)
        })
    })

    it.each([
      { table: 'other', keyPrisoner: davidJones },
      { table: 'any', keyPrisoner: mockMovePrisoner(davidJones, 'LEI', 'Leeds (HMP)') },
    ])('does not reveal the establishment through sort order of $table group', async ({ table, keyPrisoner }) => {
      const firstPrison = { prisonId: 'BBB', prisonName: 'Bullingdon (HMP)', cellLocation: 'B-1-001' }
      const lastPrison = { prisonId: 'YYY', prisonName: 'Wymott (HMP)', cellLocation: 'Y-1-001' }
      mockPrisoners(keyPrisoner)

      async function getOrder(sort: string, order: string, actualLocation: typeof firstPrison): Promise<string[]> {
        nonAssociationsApi.listNonAssociations.mockResolvedValueOnce(
          mockNonAssociationsList(keyPrisoner, [
            { prisoner: { ...highProfile, ...actualLocation } },
            { prisoner: { ...fredMills, ...firstPrison } },
            { prisoner: { ...andrewBrown, ...lastPrison } },
          ]),
        )
        const res = await request(app)
          .get(routeUrls.list(keyPrisoner.prisonerNumber))
          .query({ [`${table}Sort`]: sort, [`${table}Order`]: order })
          .expect(200)
        return res.text.match(/Mills, Fred|Brown, Andrew|Smith, Walter/g)
      }

      for (const sort of ['PRISON_NAME', 'PRISON_ID', 'CELL_LOCATION']) {
        for (const order of ['ASC', 'DESC']) {
          // eslint-disable-next-line no-await-in-loop
          const whenFirst = await getOrder(sort, order, { prisonId: 'AAA', prisonName: 'Altcourse', cellLocation: 'A' })
          // eslint-disable-next-line no-await-in-loop
          const whenLast = await getOrder(sort, order, { prisonId: 'ZZZ', prisonName: 'York', cellLocation: 'Z' })
          expect(whenFirst).toHaveLength(3)
          expect(whenFirst).toEqual(whenLast)
        }
      }
    })

    it('does not reveal that the prisoner is in the same establishment as the key prisoner', () => {
      const keyPrisoner = mockMovePrisoner(davidJones, highProfile.prisonId, highProfile.prisonName)
      mockPrisoners(keyPrisoner)
      nonAssociationsApi.listNonAssociations.mockResolvedValueOnce(
        mockNonAssociationsList(keyPrisoner, [{ prisoner: highProfile }]),
      )

      return request(app)
        .get(routeUrls.list(keyPrisoner.prisonerNumber))
        .expect(200)
        .expect(res => {
          expectHidden(res)
          expect(res.text).toContain('In establishments')
          expect(res.text).not.toContain('Other establishments')
        })
    })

    it('does not reveal where the key prisoner is through headings or the other prisoners', () => {
      const inSamePrison = mockMovePrisoner(andrewBrown, highProfile.prisonId, 'Same prison as key prisoner')
      mockPrisoners(highProfile)
      nonAssociationsApi.listNonAssociations.mockResolvedValueOnce(
        mockNonAssociationsList(highProfile, [{ prisoner: inSamePrison }, { prisoner: davidJones }]),
      )

      return request(app)
        .get(routeUrls.list(highProfile.prisonerNumber))
        .expect(200)
        .expect(res => {
          expectHidden(res)
          expect(res.text).toContain('In establishments')
          expect(res.text).not.toContain('Other establishments')
        })
    })

    it('hides location of the key prisoner when non-associations cannot be loaded', () => {
      mockPrisoners(highProfile)
      nonAssociationsApi.listNonAssociations.mockRejectedValueOnce(new Error('API unavailable'))

      return request(app).get(routeUrls.list(highProfile.prisonerNumber)).expect(200).expect(expectHidden)
    })
  })
})
