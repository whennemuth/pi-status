/* Copied from integration-huron-person-fargate/dashboard/src/authorization/RoleCatalog.ts; changed: this app's roles and policies, and an implicit role. */
import { Policy } from './Policy';
import { Role } from './Role';

/** The roles a landscape's dashboard knows (authorization-plan.md, decision 5) */
export interface RoleCatalog {
  /** The role of this name, if the catalog has one */
  getRole(name: string): Role | undefined;
  /** Every role, in the catalog's order */
  listRoles(): Role[];
  /** Roles every signed-in user holds without an assignment */
  implicitRoles?(): string[];
}

/** What pruning a set of roles kept, and what it dropped with the kept role that covers each */
export type PrunedRoles = { kept: string[]; pruned: { role: string; coveredBy: string }[] };

/**
 * Drop the roles another chosen role covers (authorization-plan.md, decision 15): a role is covered when every action
 * it grants is also granted by another chosen role, so holding it adds nothing. Actions are compared, not a ranking of
 * roles. Of two roles granting the same actions, the later in the catalog is kept. Names the catalog doesn't know are
 * kept as they are (refusing them is the caller's business). Kept roles come back in the catalog's order.
 */
export const pruneCoveredRoles = (catalog: RoleCatalog, names: string[]): PrunedRoles => {
  const order = catalog.listRoles().map(role => role.name);
  const chosen = [...new Set(names)];
  const known = chosen.filter(name => order.includes(name)).sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const actionsOf = new Map(known.map(name => [name, new Set(catalog.getRole(name)!.actions())]));
  const covers = (by: string, role: string): boolean => {
    const mine = actionsOf.get(role)!;
    const theirs = actionsOf.get(by)!;
    if (by === role || [...mine].some(action => !theirs.has(action))) {
      return false;
    }
    // A strictly larger set covers; an equal one only from later in the catalog, so one of the two is kept
    return theirs.size > mine.size || order.indexOf(by) > order.indexOf(role);
  };
  const kept = known.filter(role => !known.some(by => covers(by, role)));
  const pruned = known
    .filter(role => !kept.includes(role))
    // Covering is transitive, so some kept role covers each dropped one
    .map(role => ({ role, coveredBy: kept.find(by => covers(by, role))! }));
  return { kept: [...kept, ...chosen.filter(name => !order.includes(name))], pruned };
};

/**
 * The app's roles, policies and actions, defined in code. A table-backed catalog could replace it behind
 * RoleCatalog without changing anything else.
 *
 * Submitter and Reviewer are assignable roles for now, so the mockups can switch between them; once the workflow
 * rules are built, they come from the approver directory instead (a person is a unit's submitter or reviewer because the directory says so).
 */
export class StaticRoleCatalog implements RoleCatalog {
  static readonly POLICIES = {
    Preparing: new Policy('Preparing', 'Prepare draft applications for others', ['application:prepare']),
    Submitting: new Policy('Submitting', "Submit, withdraw and resubmit a unit's applications", ['application:submit']),
    Reviewing: new Policy('Reviewing', 'Endorse or decline, add requirements, return for revision', ['application:review']),
    Deciding: new Policy('Deciding', 'Approve or deny applications', ['application:decide']),
    StatusReading: new Policy('StatusReading', "See people's PI status and the reports", ['status:read', 'reports:read']),
    Administering: new Policy('Administering', "The Office of Research's work on applications, and the app's configuration", ['application:administer', 'configuration:edit']),
    AccessAdministration: new Policy('AccessAdministration', "Manage who holds which roles, and see the app through another person's roles", ['access:admin', 'access:impersonate']),
    AuditReview: new Policy('AuditReview', 'Read the audit trail', ['audit:read'])
  };

  /** Every signed-in user holds it without an assignment (any BU user may prepare) */
  static readonly IMPLICIT_ROLE = 'Preparer';

  private readonly roles: Role[];

  constructor() {
    const p = StaticRoleCatalog.POLICIES;
    // From least to most, the order the Access page lists them in. No two grant the same actions
    this.roles = [
      new Role(StaticRoleCatalog.IMPLICIT_ROLE, 'Prepares draft applications for others (every signed-in user)', [p.Preparing]),
      new Role('StatusViewer', "Sees people's PI status and the reports (Sponsored Programs)", [p.StatusReading]),
      new Role('Submitter', "Prepares and submits a unit's applications", [p.Preparing, p.Submitting]),
      new Role('Reviewer', 'Reviews applications on their route', [p.Reviewing]),
      new Role('FinalApprover', 'Decides applications (the Vice President and Associate Provost for Research, or designee)', [p.Reviewing, p.Deciding, p.StatusReading]),
      new Role('ORStaffer', 'Office of Research: reviews, administers and configures', [p.Preparing, p.Reviewing, p.StatusReading, p.Administering]),
      new Role('Admin', 'Everything, including roles and the audit trail', Object.values(p))
    ];
  }

  getRole(name: string): Role | undefined {
    return this.roles.find(role => role.name === name);
  }

  listRoles(): Role[] {
    return [...this.roles];
  }

  implicitRoles(): string[] {
    return [StaticRoleCatalog.IMPLICIT_ROLE];
  }
}
