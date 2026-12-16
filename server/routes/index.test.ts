import type { Express } from 'express'
import request from 'supertest'

import applicationInfo from '../applicationInfo'
import { transferPrisonId } from '../data/constants'
import { OffenderSearchClient } from '../data/offenderSearch'
import PrisonApi from '../data/prisonApi'
import { davidJones, mockMovePrisoner } from '../data/testData/offenderSearch'
import { mockRestClientError } from '../data/testData/restClientError'
import { appWithAllRoutes, mockUser, mockUserWithoutGlobalSearch } from './testutils/appSetup'

jest.mock('../data/offenderSearch', () => {
  // ensures that constants and functions are preserved
  type Module = typeof import('../data/offenderSearch')
  const realModule = jest.requireActual<Module>('../data/offenderSearch')
  const mockedModule = jest.createMockFromModule<Module>('../data/offenderSearch')
  return { __esModule: true, ...realModule, OffenderSearchClient: mockedModule.OffenderSearchClient }
})
jest.mock('../data/prisonApi')

let app: Express

beforeEach(() => {
  app = appWithAllRoutes({ services: { applicationInfo: applicationInfo() } })
})

describe('site root', () => {
  it('redirects to DPS home page', () => {
    return request(app)
      .get('/')
      .expect(302)
      .expect(res => {
        expect(res.redirect).toBeTruthy()
        expect(res.headers.location).toBe('http://dps.local')
      })
  })
})

describe('prisoner photos', () => {
  let offenderSearchClient: jest.Mocked<OffenderSearchClient>
  let prisonApi: jest.Mocked<PrisonApi>
  beforeEach(() => {
    offenderSearchClient = OffenderSearchClient.prototype as jest.Mocked<OffenderSearchClient>
    offenderSearchClient.getPrisoner.mockResolvedValue(davidJones)
    prisonApi = PrisonApi.prototype as jest.Mocked<PrisonApi>
  })
  afterEach(() => {
    jest.resetAllMocks()
  })

  const { prisonerNumber } = davidJones
  const imageData = Buffer.from('image data')

  it('should return the same data as returned by prison-api', () => {
    prisonApi.getPhoto.mockResolvedValue(imageData)

    return request(app)
      .get(`/prisoner/${prisonerNumber}/photo.jpeg`)
      .expect('Content-Type', /image\/jpeg/)
      .expect('Cache-Control', 'private, max-age=86400')
      .expect(200)
      .expect(res => {
        expect(prisonApi.getPhoto).toHaveBeenLastCalledWith(prisonerNumber)
        expect(res.body).toEqual(imageData)
      })
  })

  it('should return generic image if prison-api returns 404', () => {
    prisonApi.getPhoto.mockResolvedValue(null)

    return request(app)
      .get(`/prisoner/${prisonerNumber}/photo.jpeg`)
      .expect('Content-Type', /image\/jpeg/)
      .expect('Cache-Control', 'private, max-age=86400')
      .expect(200)
      .expect(res => {
        expect(prisonApi.getPhoto).toHaveBeenLastCalledWith(prisonerNumber)
        expect(res.body).toHaveLength(3054) // file size of assets/images/prisoner.jpeg
      })
  })

  it.each([
    {
      scenario: 'in a prison outside the caseloads of a user with global search',
      prisoner: mockMovePrisoner(davidJones, 'LEI'),
      user: mockUser,
    },
    {
      scenario: 'being transferred and user does not have global search',
      prisoner: mockMovePrisoner(davidJones, transferPrisonId),
      user: mockUserWithoutGlobalSearch,
    },
  ])('should return generic image without loading the photo if prisoner is $scenario', ({ prisoner, user }) => {
    app = appWithAllRoutes({
      services: { applicationInfo: applicationInfo() },
      userSupplier: () => user,
    })
    offenderSearchClient.getPrisoner.mockResolvedValue(prisoner)

    return request(app)
      .get(`/prisoner/${prisonerNumber}/photo.jpeg`)
      .expect('Content-Type', /image\/jpeg/)
      .expect('Cache-Control', 'no-store')
      .expect(200)
      .expect(res => {
        expect(prisonApi.getPhoto).not.toHaveBeenCalled()
        expect(res.body).toHaveLength(3054)
      })
  })

  it('should not load the photo if prisoner is not found', () => {
    offenderSearchClient.getPrisoner.mockRejectedValue(mockRestClientError(404))

    return request(app)
      .get(`/prisoner/${prisonerNumber}/photo.jpeg`)
      .expect(404)
      .expect(() => {
        expect(prisonApi.getPhoto).not.toHaveBeenCalled()
      })
  })
})

describe('Product info', () => {
  it('should return product ID', () => {
    return request(app)
      .get('/info')
      .expect('Content-Type', /application\/json/)
      .expect(res => {
        expect(res.body).toHaveProperty('productId', 'UNASSIGNED')
      })
  })
})
