import {
  NonAssociationsApi as BaseApi,
  systemUsers as systemUsernames,
  type NonAssociation,
  type NonAssociationsList,
  type NonAssociationsListItem,
  type SortBy,
  type SortDirection,
} from '@ministryofjustice/hmpps-non-associations-api'

import logger from '../../logger'
import config from '../config'
import { nameOfPerson } from '../utils/utils'
import { transferPrisonId, outsidePrisonId } from './constants'
import type ManageUsersApiClient from './manageUsersApiClient'
import type { PrisonUser } from './manageUsersApiClient'

export const maxCommentLength = 240 as const

export class NonAssociationsApi extends BaseApi {
  constructor(systemToken: string) {
    super(systemToken, config.apis.hmppsNonAssociationsApi, logger)
  }
}

/** Display name for internal system usernames, which are not real users */
const systemUserName = 'System'

/** How long a staff member’s name is remembered for */
const staffNameCacheMilliseconds = 60 * 60 * 1000
/** Most staff names remembered at once; the oldest is forgotten first */
const staffNameCacheMaxSize = 10_000
/** Most usernames sent in one lookup; the NOMIS database refuses more than 1,000 */
const staffNameLookupMaxSize = 500

/**
 * Staff display names by username, shared across requests to avoid looking up the same people on every page.
 * Usernames that do not belong to prison staff are remembered as null.
 */
const staffNameCache = new Map<string, { name: string | null; expires: number }>()

/** Forget all remembered staff names; for use in tests */
export function clearStaffNameCache(): void {
  staffNameCache.clear()
}

function rememberStaffName(username: string, name: string | null): void {
  // Map keeps insertion order, so remove any expired entry for this user first to move it to the end (newest);
  // then if full, make room by forgetting the first (oldest) entry
  staffNameCache.delete(username)
  if (staffNameCache.size >= staffNameCacheMaxSize) {
    staffNameCache.delete(staffNameCache.keys().next().value)
  }
  staffNameCache.set(username, { name, expires: Date.now() + staffNameCacheMilliseconds })
}

/**
 * Looks up prison staff display names from Manage Users
 * @returns map of username to display name; usernames that could not be found or looked up are missing
 */
async function getStaffNamesMap(
  manageUsersApi: ManageUsersApiClient,
  systemToken: string,
  staffUsernameSet: Set<string>,
): Promise<Map<string, string>> {
  const staffNamesMap = new Map<string, string>()
  const usernamesToLookUp: string[] = []

  staffUsernameSet.forEach(username => {
    if (!username) {
      return
    }
    const cached = staffNameCache.get(username)
    if (systemUsernames.includes(username)) {
      staffNamesMap.set(username, systemUserName)
    } else if (!cached || cached.expires <= Date.now()) {
      usernamesToLookUp.push(username)
    } else if (cached.name) {
      staffNamesMap.set(username, cached.name)
    }
  })

  const batches: string[][] = []
  for (let start = 0; start < usernamesToLookUp.length; start += staffNameLookupMaxSize) {
    batches.push(usernamesToLookUp.slice(start, start + staffNameLookupMaxSize))
  }

  await Promise.all(
    batches.map(async batch => {
      let prisonUsers: Record<string, PrisonUser>
      try {
        prisonUsers = await manageUsersApi.getPrisonUsersByUsernames(
          systemToken,
          batch.map(username => username.toUpperCase()),
        )
      } catch {
        // The page is still useful without these staff names, and the API client has already logged the error.
        // Nothing in this batch is remembered, so the next page view tries it again.
        return
      }
      batch.forEach(username => {
        const user = prisonUsers[username.toUpperCase()] // NOMIS usernames are always in capitals
        const name = user ? nameOfPerson(user) : null
        rememberStaffName(username, name)
        if (name) {
          staffNamesMap.set(username, name)
        }
      })
    }),
  )

  return staffNamesMap
}

/**
 * Private method to hydrate `NonAssociationsListItem` and `NonAssociation` with staff names
 */
function lookupStaff<O extends { updatedBy: string; closedBy: string | null }>(
  /** Made by `getStaffNamesMap` */
  staffNamesMap: Map<string, string>,
  nonAssociation: O,
): O {
  const { updatedBy, closedBy } = nonAssociation
  return {
    ...nonAssociation,
    updatedBy: staffNamesMap.get(updatedBy) ?? updatedBy,
    closedBy: closedBy && (staffNamesMap.get(closedBy) ?? closedBy),
  }
}

/**
 * Hydrates `NonAssociationsList` with staff names
 */
export async function lookupStaffInNonAssociations<List extends NonAssociationsList>(
  manageUsersApi: ManageUsersApiClient,
  systemToken: string,
  nonAssociationsList: List,
): Promise<List> {
  const staffUsernameSet = new Set<string>()
  nonAssociationsList.nonAssociations.forEach(nonAssociation => {
    staffUsernameSet.add(nonAssociation.updatedBy)
    if (nonAssociation.closedBy) {
      staffUsernameSet.add(nonAssociation.closedBy)
    }
  })
  const staffNamesMap = await getStaffNamesMap(manageUsersApi, systemToken, staffUsernameSet)
  return {
    ...nonAssociationsList,
    nonAssociations: nonAssociationsList.nonAssociations.map(nonAssociation =>
      lookupStaff(staffNamesMap, nonAssociation),
    ),
  }
}

/**
 * Hydrates `NonAssociation` with staff names
 */
export async function lookupStaffInNonAssociation<N extends NonAssociation>(
  manageUsersApi: ManageUsersApiClient,
  systemToken: string,
  nonAssociation: N,
): Promise<N> {
  const staffUsernameSet = new Set<string>([nonAssociation.updatedBy])
  if (nonAssociation.closedBy) {
    staffUsernameSet.add(nonAssociation.closedBy)
  }
  const staffNamesMap = await getStaffNamesMap(manageUsersApi, systemToken, staffUsernameSet)
  return lookupStaff(staffNamesMap, nonAssociation)
}

interface NonAssociationNoGroups {
  type: 'noGroups'
}

interface NonAssociationGroupsWithPrison<Item extends NonAssociationsListItem> {
  type: 'threeGroups'
  same: Item[]
  other: Item[]
  outside: Item[]
}

interface NonAssociationGroupsWithoutPrison<Item extends NonAssociationsListItem> {
  type: 'twoGroups'
  any: Item[]
  outside: Item[]
}

export type NonAssociationGroups<Item extends NonAssociationsListItem = NonAssociationsListItem> =
  | NonAssociationNoGroups
  | NonAssociationGroupsWithPrison<Item>
  | NonAssociationGroupsWithoutPrison<Item>

/**
 * Groups items within a {@link NonAssociationsList} into:
 *
 * * same establishment
 * * other establishments
 * * being transferred or outside
 *
 * by location with respect to key prisoner’s prison ID
 * _or_ if the prison ID indicates the key person is being transferred or is outside:
 *
 * * any establishment
 * * being transferred or outside
 */
export function groupListByLocation<Item extends NonAssociationsListItem>(
  list: NonAssociationsList<Item>,
): NonAssociationGroups<Item> {
  if (list.nonAssociations.length === 0) {
    return { type: 'noGroups' } satisfies NonAssociationNoGroups
  }

  if (list.prisonId === transferPrisonId || list.prisonId === outsidePrisonId || !list.prisonId) {
    // key prisoner is not in a prison
    const groups: NonAssociationGroupsWithoutPrison<Item> = {
      type: 'twoGroups',
      any: [],
      outside: [],
    }
    list.nonAssociations.forEach(item => {
      if (
        item.otherPrisonerDetails.prisonId === transferPrisonId ||
        item.otherPrisonerDetails.prisonId === outsidePrisonId ||
        !item.otherPrisonerDetails.prisonId
      ) {
        groups.outside.push(item)
      } else {
        groups.any.push(item)
      }
    })
    return groups
  }

  // key prisoner is in some prison
  const groups: NonAssociationGroupsWithPrison<Item> = {
    type: 'threeGroups',
    same: [],
    other: [],
    outside: [],
  }
  list.nonAssociations.forEach(item => {
    if (
      item.otherPrisonerDetails.prisonId === transferPrisonId ||
      item.otherPrisonerDetails.prisonId === outsidePrisonId ||
      !item.otherPrisonerDetails.prisonId
    ) {
      groups.outside.push(item)
    } else if (item.otherPrisonerDetails.prisonId === list.prisonId) {
      groups.same.push(item)
    } else {
      groups.other.push(item)
    }
  })
  return groups
}

/**
 * Sort an array of non-association list items
 */
export function sortList<Item extends NonAssociationsListItem>(
  list: Item[],
  sort: SortBy,
  order: SortDirection,
): Item[] {
  let comparator: (first: NonAssociationsListItem, second: NonAssociationsListItem) => number
  const reversed = order === 'DESC' ? -1 : 1
  switch (sort) {
    case 'WHEN_CREATED':
      comparator = (first, second) => reversed * (first.whenCreated.valueOf() - second.whenCreated.valueOf())
      break
    case 'WHEN_UPDATED':
      comparator = (first, second) => reversed * (first.whenUpdated.valueOf() - second.whenUpdated.valueOf())
      break
    case 'WHEN_CLOSED':
      comparator = (first, second) => reversed * ((first.closedAt?.valueOf() ?? 0) - (second.closedAt?.valueOf() ?? 0))
      break
    case 'LAST_NAME':
      comparator = (first, second) =>
        reversed * first.otherPrisonerDetails.lastName.localeCompare(second.otherPrisonerDetails.lastName)
      break
    case 'FIRST_NAME':
      comparator = (first, second) =>
        reversed * first.otherPrisonerDetails.firstName.localeCompare(second.otherPrisonerDetails.firstName)
      break
    case 'PRISONER_NUMBER':
      comparator = (first, second) =>
        reversed * first.otherPrisonerDetails.prisonerNumber.localeCompare(second.otherPrisonerDetails.prisonerNumber)
      break
    case 'PRISON_ID':
      comparator = (first, second) =>
        reversed * (first.otherPrisonerDetails.prisonId ?? '').localeCompare(second.otherPrisonerDetails.prisonId ?? '')
      break
    case 'PRISON_NAME':
      comparator = (first, second) =>
        reversed *
        (first.otherPrisonerDetails.prisonName ?? '').localeCompare(second.otherPrisonerDetails.prisonName ?? '')
      break
    case 'CELL_LOCATION':
      comparator = (first, second) =>
        reversed *
        (first.otherPrisonerDetails.cellLocation ?? '').localeCompare(second.otherPrisonerDetails.cellLocation ?? '')
      break
    default:
      throw new Error('Unexpected sort-by')
  }
  return list.sort(comparator)
}
