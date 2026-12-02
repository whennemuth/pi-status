/**
 * Adapted from integration-huron-person-fargate/dashboard/src/authorization/Actions.ts.
 *
 * What a signed-in user may be allowed to do (PLAN.md, A3). A route, or a choice within a request, needs exactly one
 * action; a role grants it through one of its policies. Actions on an application are further limited by unit in the
 * domain layer (Phase 2): a Reviewer acts only on applications whose route names them.
 */
export const ACTIONS = [
  /** Prepare a draft application for someone else (any signed-in BU user) */
  'application:prepare',
  /** Submit, withdraw and resubmit applications for a unit; prepare one's own */
  'application:submit',
  /** Endorse or decline, add and mark requirements, return for revision */
  'application:review',
  /** Approve or deny, attach conditions of approval, set the effective date */
  'application:decide',
  /** The Office of Research's work: route changes, waivers, disputes, revocation, Huron resync */
  'application:administer',
  /** Plates, pairings, approver directory, durations, eligibility rules, picklists, email templates */
  'configuration:edit',
  /** See people's PI status and its history (not the application documents) */
  'status:read',
  /** See the reports */
  'reports:read',
  /** Read and change who holds which roles */
  'access:admin',
  /** See the app through another person's roles */
  'access:impersonate',
  /** Read the audit trail */
  'audit:read'
] as const;

export type Action = typeof ACTIONS[number];

export const isAction = (value: unknown): value is Action => (ACTIONS as readonly string[]).includes(value as string);
