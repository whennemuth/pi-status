/* Copied from integration-huron-person-fargate/dashboard/src/authorization/RoutePermissions.ts; changed: this app's routes. */
import { Action } from './Actions';

/**
 * What a request needs before it is routed (authorization-plan.md, decision 7: one gate, deny by default):
 * - `page`: a page or the sign-in routes, which need only authentication, as before;
 * - `signed-in`: `/api/me`, which needs only sign-in (a user with no role may ask who they are);
 * - `action`: the action the route needs, and whether it changes anything (decision 14: while impersonating, only
 *   requests that change nothing are allowed);
 * - `impersonation`: starting (`POST`) or stopping (`DELETE`) impersonation, checked against the signed-in user's
 *   own roles, never the impersonated person's; stopping is allowed while impersonating;
 * - `method-not-allowed`: a known route asked with a method it doesn't serve, answered `405` as the handler always
 *   has, without asking for a role, since it reveals nothing;
 * - `unmapped`: an `/api/*` route with no mapping, denied (`403`), so a route added without a mapping is closed.
 */
export type RoutePermission =
  | { kind: 'page' }
  | { kind: 'signed-in' }
  | { kind: 'action'; action: Action; changes: boolean }
  | { kind: 'impersonation'; stop: boolean }
  | { kind: 'method-not-allowed'; allow: string[] }
  | { kind: 'unmapped' };

type MethodMap = { [method: string]: RoutePermission };

const read = (action: Action): RoutePermission => ({ kind: 'action', action, changes: false });
const change = (action: Action): RoutePermission => ({ kind: 'action', action, changes: true });

export class RoutePermissions {
  /** Pages and the sign-in routes: anything outside `/api/` the handler serves needs only authentication */
  static readonly PAGES = ['/', '/login-page', '/login-redirect'];

  /**
   * Exact `/api/*` paths, by method. Every new `/api` route must be added here (and to the gate's tests), or the gate
   * refuses it.
   */
  static readonly ROUTES: { [path: string]: MethodMap } = {
    '/api/me': { GET: { kind: 'signed-in' } },

    // Administration and impersonation
    // Everyone with a role, and giving roles to several people at once (only to those who hold none)
    '/api/access/assignments': { GET: read('access:admin'), POST: change('access:admin') },
    '/api/access/roles': { GET: read('access:admin') },
    '/api/audit': { GET: read('audit:read') },
    '/api/impersonation': { POST: { kind: 'impersonation', stop: false }, DELETE: { kind: 'impersonation', stop: true } },

    // Applications: anyone signed in may prepare; which applications each person sees is decided per application
    '/api/applications': { GET: read('application:prepare'), POST: change('application:prepare') },
    '/api/form-definition': { GET: read('application:prepare') },
    '/api/people/search': { GET: read('application:prepare') },
    '/api/precheck': { GET: read('application:prepare') },
    // Who an application would go to (stub over the sample directory)
    '/api/approvers/resolve': { GET: read('application:prepare') },

    // PI status: which people each viewer may look up is decided per person (status viewers, the final approver and
    // the Office of Research anyone; a submitter, the people of their units)
    '/api/status/search': { GET: read('application:prepare') },
    // The Office of Research's workspace, the reports and the configuration
    '/api/workspace': { GET: read('application:administer') },
    '/api/reports': { GET: read('reports:read') },
    '/api/configuration': { GET: read('configuration:edit') },
    // Stubs: the organization tree, the HRS proposal and award lookup, invitations
    '/api/orgs/search': { GET: read('configuration:edit') },
    '/api/hrs/awards/search': { GET: read('application:administer') },
    '/api/invitations': { POST: change('application:administer') }
  };

  /**
   * `/api/*` paths matching a pattern, by method. An application's actions are grouped by the action the gate checks;
   * the workflow rules then decide whether this viewer may take it on this application now.
   */
  static readonly PATTERNS: { pattern: RegExp; methods: MethodMap }[] = [
    { pattern: /^\/api\/applications\/[A-Z0-9-]+$/, methods: { GET: read('application:prepare'), PUT: change('application:prepare'), DELETE: change('application:prepare') } },
    // Sending a draft to the submitters; reopening (a withdrawn one by its submitter, a denied one by the final approver)
    { pattern: /^\/api\/applications\/[A-Z0-9-]+\/actions\/(send|reopen)$/, methods: { POST: change('application:prepare') } },
    // Submitting is a unit submitter's, or, for a submitter's own application, the chair's or director's (who hold no
    // Submitter role): the gate lets anyone signed in ask, and the workflow rules decide
    { pattern: /^\/api\/applications\/[A-Z0-9-]+\/actions\/submit$/, methods: { POST: change('application:prepare') } },
    { pattern: /^\/api\/applications\/[A-Z0-9-]+\/actions\/withdraw$/, methods: { POST: change('application:submit') } },
    {
      pattern: /^\/api\/applications\/[A-Z0-9-]+\/actions\/(endorse|decline|retract|return|add-requirement|mark-requirement|waive-requirement)$/,
      methods: { POST: change('application:review') }
    },
    { pattern: /^\/api\/applications\/[A-Z0-9-]+\/actions\/(approve|deny)$/, methods: { POST: change('application:decide') } },
    { pattern: /^\/api\/applications\/[A-Z0-9-]+\/actions\/(confirm-dispute|reject-dispute|change-route)$/, methods: { POST: change('application:administer') } },
    { pattern: /^\/api\/applications\/[A-Z0-9-]+\/route-from-plate$/, methods: { GET: read('application:administer') } },
    // One person's PI status; a renewal is the department's (its submitters, or the Office of Research)
    { pattern: /^\/api\/status\/[A-Z0-9-]+$/, methods: { GET: read('application:prepare') } },
    { pattern: /^\/api\/status\/[A-Z0-9-]+\/renew$/, methods: { POST: change('application:prepare') } },
    { pattern: /^\/api\/status\/[A-Z0-9-]+\/(revoke|resync)$/, methods: { POST: change('application:administer') } },
    { pattern: /^\/api\/configuration\/[a-z]+$/, methods: { PUT: change('configuration:edit') } },
    { pattern: /^\/api\/orgs\/[A-Z0-9-]+\/ancestors$/, methods: { GET: read('configuration:edit') } }
  ];

  /** `/api/*` paths under a prefix, by method */
  static readonly PREFIXES: { prefix: string; methods: MethodMap }[] = [
    // One person's assignments: read, replace (with the last-Admin safeguard, step 5) or remove
    {
      prefix: '/api/access/assignments/',
      methods: { GET: read('access:admin'), PUT: change('access:admin'), DELETE: change('access:admin') }
    }
  ];

  static permissionFor(method: string, path: string): RoutePermission {
    if (!path.startsWith('/api/')) {
      // Pages, and anything else outside the API, which the handler answers (a 404 for an unknown page) after
      // authentication as before
      return { kind: 'page' };
    }
    const methods = RoutePermissions.ROUTES[path]
      ?? RoutePermissions.PREFIXES.find(({ prefix }) => path.startsWith(prefix) && path.length > prefix.length)?.methods
      ?? RoutePermissions.PATTERNS.find(({ pattern }) => pattern.test(path))?.methods;
    if (!methods) {
      return { kind: 'unmapped' };
    }
    const verb = (method || 'GET').toUpperCase();
    // A HEAD is a GET without the body: it needs what the GET needs
    const permission = methods[verb] ?? (verb === 'HEAD' ? methods.GET : undefined);
    return permission ?? { kind: 'method-not-allowed', allow: Object.keys(methods) };
  }

  /**
   * Whether a request with this permission may go ahead while impersonating (decision 14): pages, `/api/me`,
   * reads, and stopping impersonation (or starting it for someone else, which replaces it). Anything that changes
   * something is refused, "Stop impersonating to do this".
   */
  static allowedWhileImpersonating(permission: RoutePermission): boolean {
    switch (permission.kind) {
      case 'action': return !permission.changes;
      case 'unmapped': return false;
      default: return true;
    }
  }
}
