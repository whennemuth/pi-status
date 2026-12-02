/* Copied from integration-huron-person-fargate/dashboard/src/audit/AuditTrail.ts; changed: this app's audited actions. */
import { Action } from '../authorization/Actions';
import { AuthorizationDecision } from '../authorization/Authorizer';
import { Principal } from '../authorization/Principal';
import { RoutePermission } from '../authorization/RoutePermissions';
import { ANONYMOUS, AuditEntry, AuditStore } from './AuditStore';

/**
 * The actions whose allowed requests are audited (every change, and every read of an application's
 * details or attachments). audit:read and reports:read aren't (noise), nor are access:admin's reads.
 */
export const AUDITED_WHEN_ALLOWED: readonly Action[] = [
  'application:prepare', 'application:submit', 'application:review', 'application:decide', 'application:administer',
  'configuration:edit', 'status:read', 'access:admin'
];

/** The longest detail kept: a short note, not a payload */
export const MAX_DETAIL_LENGTH = 500;

/** The actions audited only when they change something: reading the configuration or roles changes nothing */
const AUDITED_ONLY_FOR_CHANGES: readonly Action[] = ['configuration:edit', 'access:admin'];

/**
 * Whether an allowed request with this permission is audited: its action is one of AUDITED_WHEN_ALLOWED, except the
 * reads of an action audited only for its changes (a run's review, the Access page's lists)
 */
export const auditsAllowed = (permission: RoutePermission): permission is Extract<RoutePermission, { kind: 'action' }> =>
  permission.kind === 'action'
  && AUDITED_WHEN_ALLOWED.includes(permission.action)
  && !(AUDITED_ONLY_FOR_CHANGES.includes(permission.action) && !permission.changes);

/** What an audited request was done to, and a short note of how, from its route and body */
export const describeRequest = (path: string, body: string | null): { target?: string; detail?: string } => {
  let fields: Record<string, any> = {};
  try {
    const parsed = body ? JSON.parse(body) : {};
    fields = parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    // An unparsable body is answered 400 by its route; the record still says who tried what
  }
  const text = (value: unknown) => (typeof value === 'string' || typeof value === 'number') && `${value}`.trim() ? `${value}`.trim() : undefined;
  switch (path) {
    case '/api/access/assignments': {
      // A bulk grant: how many people, and the roles asked for (each person granted gets a record of their own)
      const count = Array.isArray(fields.principals) ? fields.principals.length : 0;
      const roles = Array.isArray(fields.roles) ? `roles=${fields.roles.join(',') || 'none'}` : undefined;
      return { target: `${count} ${count === 1 ? 'person' : 'people'}`, ...(roles && { detail: roles }) };
    }
    case '/api/applications':
      // A new draft: who it's for
      return { target: text(fields.applicantBuid) ?? (fields.forMyself ? 'themselves' : text(fields.notFound?.name)), detail: 'new draft' };
    default: {
      // An application: its id, and the action taken on it
      const application = path.match(/^\/api\/applications\/([A-Z0-9-]+)(?:\/actions\/([a-z-]+))?$/);
      if (application) {
        return { target: application[1], ...(application[2] && { detail: application[2] }) };
      }
      // A person's PI status: the person, and what was done (renew, revoke with its reason, resync)
      const status = path.match(/^\/api\/status\/([A-Z0-9-]+)(?:\/([a-z]+))?$/);
      if (status) {
        const reason = text(fields.reason);
        return { target: status[1], ...(status[2] && { detail: reason ? `${status[2]}: ${reason}` : status[2] }) };
      }
      // A configuration kind, saved as a whole
      const configuration = path.match(/^\/api\/configuration\/([a-z]+)$/);
      if (configuration) {
        return { target: `configuration: ${configuration[1]}`, detail: 'saved' };
      }
      // One person's assignments: the person, and the roles they were given
      const person = path.match(/^\/api\/access\/assignments\/([^/]+)$/)?.[1];
      if (!person) {
        return {};
      }
      let target = person;
      try { target = decodeURIComponent(person); } catch { /* kept as sent */ }
      const roles = Array.isArray(fields.roles) ? `roles=${fields.roles.join(',') || 'none'}` : undefined;
      return { target, ...(roles && { detail: roles }) };
    }
  }
};

/**
 * The audit trail of one request (decision 9): who made it, in which landscape, bound once; then what was decided and
 * how it went. Recording never fails the request: a write error is logged and swallowed.
 */
export class AuditTrail {
  private deniedRecorded = false;
  /** A detail the route gave, in place of the one taken from the request (a role change's roles as saved) */
  private routeDetail?: string;

  /** viewedAs: while impersonating, the person whose roles decided the request (decision 14) */
  constructor(private readonly params: { store: AuditStore; landscape: string; principal: Principal; viewedAs?: Principal }) {}

  /** Who made the request, as recorded: the signed-in user's buPrincipal, or anonymous */
  get buPrincipal(): string {
    return this.params.principal.buPrincipal ?? ANONYMOUS;
  }

  /** Whether this request's denial is already recorded (a choice refused within the route) */
  get denialRecorded(): boolean {
    return this.deniedRecorded;
  }

  async record(entry: Omit<AuditEntry, 'landscape' | 'buPrincipal'>): Promise<void> {
    const { store, landscape, viewedAs } = this.params;
    const detail = entry.detail && entry.detail.length > MAX_DETAIL_LENGTH ? `${entry.detail.slice(0, MAX_DETAIL_LENGTH - 1)}…` : entry.detail;
    try {
      await store.append({
        ...entry, ...(detail !== undefined && { detail }), landscape, buPrincipal: this.buPrincipal,
        ...(viewedAs?.buPrincipal && { viewedAs: viewedAs.buPrincipal })
      });
    } catch (error) {
      console.error(`Couldn't record ${entry.decision} ${entry.action} for ${this.buPrincipal} in the audit trail: ${error instanceof Error ? error.message : error}`);
    }
  }

  /** A denial, with the reason as its detail */
  async denied(decision: AuthorizationDecision, target?: string): Promise<void> {
    this.deniedRecorded = true;
    await this.record({ action: decision.action, decision: 'DENIED', ...(target && { target }), detail: decision.reason });
  }

  /** What the route did, said more exactly than the request can (e.g. the roles saved, after pruning) */
  note(detail: string): void {
    this.routeDetail = detail;
  }

  /** An allowed request, once its route has answered: SUCCEEDED for a 2xx, else FAILED */
  async allowed(action: Action, statusCode: number, request: { target?: string; detail?: string }): Promise<void> {
    const described = this.routeDetail === undefined ? request : { ...request, detail: this.routeDetail };
    await this.record({
      action, decision: 'ALLOWED', outcome: statusCode >= 200 && statusCode < 300 ? 'SUCCEEDED' : 'FAILED',
      ...(described.target && { target: described.target }),
      ...(described.detail && { detail: statusCode >= 300 ? `${described.detail} (HTTP ${statusCode})` : described.detail }),
      ...(!described.detail && statusCode >= 300 && { detail: `HTTP ${statusCode}` })
    });
  }
}
