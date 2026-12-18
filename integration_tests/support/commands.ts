import { davidJones } from '../../server/data/testData/offenderSearch'
import { defaultRoles } from '../mockApis/auth'
import Page from '../pages/page'
import ListPage from '../pages/nonAssociations/list'
import GoogleAnalyticsTracker, { type GtagCall } from './googleAnalyticsTracker'

Cypress.Commands.add('signIn', (options = { failOnStatusCode: true }): Cypress.Chainable<Cypress.AUTWindow> => {
  cy.request('/')
  return cy.task('getSignInUrl').then((url: string) => cy.visit(url, options))
})

Cypress.Commands.add('trackGoogleAnalyticsCalls', (): Cypress.Chainable<GoogleAnalyticsTracker> => {
  const tracker = new GoogleAnalyticsTracker()
  cy.window().then(win => {
    // eslint-disable-next-line no-param-reassign
    win.gtag = (...args: GtagCall) => {
      tracker.trackCall(args)
    }
  })
  return cy.wrap(tracker)
})

Cypress.Commands.add('resetBasicStubs', ({ roles = defaultRoles }: { roles?: string[] } = {}) => {
  cy.task('resetStubs')
  cy.task('createToken', { roles }).then(accessToken => {
    cy.task('stubSignIn', accessToken)
  })
  cy.task('stubManageUser')
  cy.task('stubNomisUserCaseloads')
  cy.task('stubFallbackHeaderAndFooter')
  cy.task('stubAuditSqs')
  cy.task('stubHighProfilePrisoners')
})

Cypress.Commands.add('verifyAuditEvents', (events: object[]) => {
  return cy.task('getSentAuditEvents', events.length).should('deep.equal', events)
})

Cypress.Commands.add('navigateToDavidJonesNonAssociations', () => {
  cy.signIn()

  cy.task('stubPrisonApiGetPhoto')
  cy.task('stubManageUsersGetStaff')
  cy.task('stubOffenderSearchGetPrisoner')
  cy.task('stubListNonAssociations')

  cy.visit(`/prisoner/${davidJones.prisonerNumber}/non-associations`)
  const listPage = Page.verifyOnPage(ListPage, 'David Jones’')

  return cy.wrap(listPage)
})
