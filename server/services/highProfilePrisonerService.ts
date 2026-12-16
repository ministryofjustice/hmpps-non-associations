import type { NonAssociationsList } from '@ministryofjustice/hmpps-non-associations-api'
import type { PermissionsService } from '@ministryofjustice/hmpps-prison-permissions-lib'

import logger from '../../logger'
import config from '../config'
import { isInPrison } from '../data/offenderSearch'

/** Shown in place of the establishment and location of a restricted prisoner */
export const restricted = 'Restricted' as const

interface PrisonerWithPrison {
  prisonerNumber: string
  prisonId?: string
}

/**
 * Same rule as isHighProfilePrisonerMiddleware in hmpps-prison-permissions-lib: a prisoner who is being
 * transferred or is outside prison is not treated as being outside the user’s caseloads
 */
function isInPrisonOutsideCaseloads(prisoner: PrisonerWithPrison, user: Express.User): boolean {
  return (
    isInPrison({ prisonId: prisoner.prisonId }) && !user.caseloads?.some(caseload => caseload.id === prisoner.prisonId)
  )
}

/** Prison ID is also replaced so that it cannot affect how prisoners are grouped, sorted or linked to */
function hideDetails<P extends PrisonerWithPrison>(prisoner: P): P {
  return { ...prisoner, prisonId: restricted, prisonName: restricted, cellLocation: restricted }
}

function isHidden(prisoner: PrisonerWithPrison): boolean {
  return prisoner.prisonId === restricted
}

/**
 * Hides where high-profile prisoners are held from users who do not have that prison in their caseloads
 */
export default class HighProfilePrisonerService {
  constructor(private readonly permissionsService: Pick<PermissionsService, 'checkHighProfilePrisonerStatuses'>) {}

  /**
   * If the check fails, every prisoner outside the user’s caseloads is treated as restricted, so that a fault
   * cannot reveal where a high-profile prisoner is held
   */
  private async getRestrictedPrisonerNumbers(
    prisoners: PrisonerWithPrison[],
    user: Express.User,
  ): Promise<Set<string>> {
    if (!config.features.highProfilePrisonersEnabled) {
      return new Set()
    }

    // the same person can appear more than once in a list of closed non-associations
    const prisonerNumbers = new Set(
      prisoners.filter(prisoner => isInPrisonOutsideCaseloads(prisoner, user)).map(prisoner => prisoner.prisonerNumber),
    )
    if (prisonerNumbers.size === 0) {
      return new Set()
    }

    try {
      return await this.permissionsService.checkHighProfilePrisonerStatuses(Array.from(prisonerNumbers))
    } catch (error) {
      logger.error(error, 'High-profile prisoner check failed: hiding details of all prisoners outside caseloads')
      return prisonerNumbers
    }
  }

  /**
   * Returns the same prisoners in the same order, with establishment and location hidden for those who are restricted
   */
  async hideRestrictedDetails<P extends PrisonerWithPrison>(prisoners: P[], user: Express.User): Promise<P[]> {
    const restrictedPrisonerNumbers = await this.getRestrictedPrisonerNumbers(prisoners, user)
    return prisoners.map(prisoner =>
      restrictedPrisonerNumbers.has(prisoner.prisonerNumber) ? hideDetails(prisoner) : prisoner,
    )
  }

  /**
   * Hides establishment and location of restricted prisoners in a list of non-associations.
   * Call before grouping and sorting the list.
   *
   * Non-associations are normally grouped by whether they are in the same prison as the key prisoner. When the key
   * prisoner is outside the user’s caseloads, that grouping would reveal where a restricted prisoner is held, so the
   * prison ID is removed from the list to put everyone who is in a prison into one group.
   *
   * Otherwise the list takes its prison ID from the key prisoner, because that is the one checked here: the list is
   * loaded separately, so could have a different prison if the key prisoner has just moved.
   */
  async hideRestrictedDetailsInList(
    list: NonAssociationsList,
    /** As returned by `hideRestrictedDetails` */
    keyPrisoner: PrisonerWithPrison,
    user: Express.User,
  ): Promise<NonAssociationsList> {
    const otherPrisoners = await this.hideRestrictedDetails(
      list.nonAssociations.map(nonAssociation => nonAssociation.otherPrisonerDetails),
      user,
    )
    const groupingWouldReveal =
      isInPrisonOutsideCaseloads(keyPrisoner, user) && [keyPrisoner, ...otherPrisoners].some(isHidden)

    return {
      ...list,
      ...(groupingWouldReveal && { prisonName: undefined, cellLocation: undefined }),
      prisonId: groupingWouldReveal ? undefined : keyPrisoner.prisonId,
      nonAssociations: list.nonAssociations.map((nonAssociation, index) => ({
        ...nonAssociation,
        otherPrisonerDetails: otherPrisoners[index],
      })),
    }
  }
}
