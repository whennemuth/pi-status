/**
 * The app's Lambda handler, behind a Function URL that only CloudFront may call.
 *
 * Adapted from integration-huron-person-fargate/dashboard/src/handlers/DashboardHandler.ts: the same sequence (origin
 * verification, authentication, one authorization gate that denies by default, routing, and the audit trail) with
 * the dashboard's own routes replaced by this app's: the page frame, who-am-I, impersonation, access
 * administration, the audit trail and the role guides.
 */
import Mustache from 'mustache';
import { AuditError } from '../platform/audit/AuditStore';
import { AuditTrail, auditsAllowed, describeRequest } from '../platform/audit/AuditTrail';
import { Action, ACTIONS } from '../platform/authorization/Actions';
import { Impersonation } from '../platform/authorization/Impersonation';
import { PrincipalResolver } from '../platform/authorization/Principal';
import { RequestAccess, RequestGate } from '../platform/authorization/RequestGate';
import { AccessRoutes, UnchangedPerson } from '../platform/handlers/AccessRoutes';
import { LambdaFunctionUrlEvent, LambdaFunctionUrlResult } from '../platform/handlers/LambdaTypes';
import { buildNavigationBar } from '../platform/handlers/NavigationBar';
import { OriginHeader } from '../platform/handlers/OriginVerification';
import { PageNavigation } from '../platform/handlers/PageNavigation';
import { Authenticator } from '../platform/services/Authentication';
import { Request } from '../platform/services/Request';
import { TemplateService } from '../platform/services/TemplateService';
import { answerApplicationRoute } from './ApplicationRoutes';
import { answerOfficeRoute } from './OfficeRoutes';
import { guidesFor } from '../services/Guides';
import { ServiceProvider } from '../services/ServiceProvider';

export const APP_TITLE = 'PI Status';
export const APP_SUBTITLE = 'Principal Investigator status requests';

export const handler = async (event: LambdaFunctionUrlEvent): Promise<LambdaFunctionUrlResult> => {
  try {
    const request = new Request(new Authenticator(event), new OriginHeader(event));
    const { path, body } = request;

    // Only CloudFront may call the Function URL
    if (!request.originVerified) {
      return request.getOriginVerifiedErrorResponse()!;
    }

    if (!request.isAuthenticated && path.startsWith('/api/')) {
      return jsonResponse(401, { error: 'Request is not authenticated. Requires a valid sign-in token.' });
    }

    // One gate before routing, deny by default
    const gate = new RequestGate(ServiceProvider.getRoleAssignmentStore(), ServiceProvider.getRoleCatalog());
    const { access, refusal } = await gate.check({
      method: request.method, path, publicMode: !request.signInRequired, claims: request.user, cookieHeader: event.headers?.cookie
    });
    // Every denial, and the allowed requests that read personal data or change something
    const audit = new AuditTrail({
      store: ServiceProvider.getAuditStore(), landscape: ServiceProvider.landscape(),
      principal: access.principal, viewedAs: access.viewedAs
    });
    if (access.impersonationDenial) {
      await audit.record({ action: 'access:impersonate', decision: 'DENIED', detail: access.impersonationDenial });
    }
    if (refusal) {
      if (access.decision) {
        access.decision.allowed
          // Allowed by the person's roles, refused because impersonating is viewing only
          ? await audit.record({ action: access.decision.action, decision: 'DENIED', ...describeRequest(path, body), detail: `${refusal.body.message}` })
          : await audit.denied(access.decision, describeRequest(path, body).target);
      }
      const response = jsonResponse(refusal.status, refusal.body);
      return withCookies({ ...response, headers: { ...response.headers, ...refusal.headers } }, access);
    }

    let response: LambdaFunctionUrlResult;
    try {
      response = await route(request, access, audit);
    } catch (error) {
      console.error('Handler error:', error);
      response = internalError(error);
    }
    if (auditsAllowed(access.permission) && !audit.denialRecorded) {
      await audit.allowed(access.permission.action, response.statusCode, describeRequest(path, body));
    }
    return withCookies(response, access);
  } catch (error) {
    console.error('Handler error:', error);
    return internalError(error);
  }
};

/** The response, carrying the Set-Cookie the gate asked for (clearing a refused impersonation cookie), unless it sets its own */
const withCookies = (response: LambdaFunctionUrlResult, access: RequestAccess): LambdaFunctionUrlResult =>
  access.setCookies.length && !response.headers?.['Set-Cookie']
    ? { ...response, headers: { ...response.headers, 'Set-Cookie': access.setCookies[0] } }
    : response;

const internalError = (error: unknown): LambdaFunctionUrlResult => jsonResponse(500, {
  error: 'Internal Server Error',
  message: error instanceof Error ? error.message : 'Unknown error'
});

const redirect = (location: string): LambdaFunctionUrlResult =>
  ({ statusCode: 302, headers: { 'content-type': 'text/html', Location: location } });

/** Answer a request the gate let through */
async function route(request: Request, access: RequestAccess, audit: AuditTrail): Promise<LambdaFunctionUrlResult> {
  const { path, queryParams } = request;
  switch (path) {
    case '/':
      if (!request.isAuthenticated) {
        return redirect('/login-page');
      }
      await recordProfile(access);
      return renderApp(request, queryParams.page, access);

    case '/login-page':
      return request.isAuthenticated ? redirect('/') : renderLoginPage();

    case '/login-redirect':
      return request.isAuthenticated ? redirect('/') : request.getLoginResponse();

    case '/api/me':
      return handleMe(access);

    case '/api/impersonation':
      return handleImpersonation(request, access, audit);

    case '/api/audit':
      return handleAudit(queryParams);

    case '/api/access/roles':
    case '/api/access/assignments':
      return handleAccess(request, access, audit);

    default: {
      if (path.startsWith('/api/access/assignments/')) {
        return handleAccess(request, access, audit);
      }
      const answer = await answerApplicationRoute(request, access) ?? await answerOfficeRoute(request, access);
      return answer ?? htmlResponse(404, '<h1>404 - Page Not Found</h1>');
    }
  }
}

/**
 * What the page may offer the user (the UI omits what the roles don't allow): the actions their roles grant
 * (the impersonated person's while impersonating), as `can.<action in camelCase>` flags for templates
 * (`{{#can.accessAdmin}}…{{/can.accessAdmin}}`), and whether they may change anything at all (not while impersonating,
 * which is viewing only: `{{#mayChange}}…{{/mayChange}}`). The page scripts get the same through `App.can()` and
 * `App.mayChange`. The API checks every request again.
 */
export const capabilities = (actions: readonly Action[], impersonating: boolean) => ({
  actions: [...actions],
  can: Object.fromEntries(ACTIONS.map(action => [camelCaseAction(action), actions.includes(action)])) as Record<string, boolean>,
  mayChange: !impersonating
});

/**
 * Local, offline runs only: the top bar's switcher between the sample users, so one browser can walk the workflow as
 * each of them. The local sign-in answers the switch (scripts/LocalSignIn.ts); a deployed app never shows it.
 */
const localUserSwitcher = (access: RequestAccess): { localUserSwitcher?: { users: { buPrincipal: string; label: string; selected: boolean }[] } } => {
  if (!ServiceProvider.isOffline() || process.env.LOCAL_USER_SWITCHER !== 'true') {
    return {};
  }
  const { SWITCHABLE_USERS } = require('../services/offline/SampleData') as typeof import('../services/offline/SampleData');
  return {
    localUserSwitcher: {
      users: SWITCHABLE_USERS.map(person => ({
        buPrincipal: person.buPrincipal!, label: `${person.name} (${person.about})`,
        selected: person.buPrincipal === access.principal.buPrincipal
      }))
    }
  };
};

/** 'access:admin' → 'accessAdmin', a name Mustache can look up */
export const camelCaseAction = (action: Action): string =>
  action.split(/[:-]/).map((part, i) => i === 0 ? part : part.charAt(0).toUpperCase() + part.slice(1)).join('');

/** The page frame (sidebar, top bar), with the pages the user may see rendered into it and the requested one (`?page=<id>`) shown */
async function renderApp(request: Request, requestedPage: string | undefined, access: RequestAccess): Promise<LambdaFunctionUrlResult> {
  try {
    const { actions, roles } = await access.authorizer.effectivePermissions();
    const allowed = capabilities(actions, !!access.viewedAs);
    const viewedAs = access.viewedAs && await personLabel(access.viewedAs.buPrincipal!);
    const navigationBar = buildNavigationBar({
      landscape: ServiceProvider.landscape(),
      landscapeTone: process.env.LANDSCAPE_TONE,
      signInRequired: request.signInRequired,
      user: request.user,
      impersonation: {
        mayImpersonate: access.mayImpersonate,
        ...(viewedAs && { person: viewedAs })
      }
    });
    // Only the pages the user may see are listed and rendered
    const navigation = PageNavigation.forActions(actions);
    const partials = TemplateService.getPartials();
    const data: Record<string, unknown> = {
      title: APP_TITLE,
      subtitle: APP_SUBTITLE,
      can: allowed.can,
      mayChange: allowed.mayChange,
      // For the page scripts (App.can(), App.mayChange): read from <body data-actions data-may-change>
      actionsAttribute: allowed.actions.join(' '),
      ...navigation.templateData(requestedPage),
      // The Audit trail page's action filter
      auditActions: ACTIONS,
      // The Your role page: a guide per role held (the impersonated person's while impersonating), then the overview
      guides: guidesFor(roles.map(role => role.name), TemplateService.getGuides()),
      ...(viewedAs && { viewedAsLabel: viewedAs.label }),
      ...localUserSwitcher(access),
      ...navigationBar,
      styles: TemplateService.getStyles(),
      scripts: TemplateService.getScripts()
    };
    // Each page is its own partial, <id>-page; Mustache can't name a partial from data, so they're rendered here
    data.pages = navigation.pageIds.map(id => {
      const partial = partials[`${id}-page`];
      if (!partial) {
        throw new Error(`No templates/partials/${id}-page.mustache for the ${id} page`);
      }
      return { id, html: Mustache.render(partial, data, partials) };
    });
    return htmlResponse(200, Mustache.render(TemplateService.getTemplate('app'), data, partials));
  } catch (error) {
    console.error('Error rendering the app:', error);
    return htmlResponse(500, '<h1>Error loading the page</h1>');
  }
}

function renderLoginPage(): LambdaFunctionUrlResult {
  try {
    const html = Mustache.render(TemplateService.getTemplate('login'), {
      title: APP_TITLE, subtitle: APP_SUBTITLE, styles: TemplateService.getStyles()
    });
    return htmlResponse(200, html);
  } catch (error) {
    console.error('Error rendering the sign-in page:', error);
    return htmlResponse(500, '<h1>Error loading the sign-in page</h1>');
  }
}

/** The Access page's routes (AccessRoutes), behind the gate's access:admin; a change is recorded as granted by the user */
async function handleAccess(request: Request, access: RequestAccess, audit: AuditTrail): Promise<LambdaFunctionUrlResult> {
  const routes = new AccessRoutes({ store: ServiceProvider.getRoleAssignmentStore(), catalog: ServiceProvider.getRoleCatalog() });
  const { status, body } = await routes.answer({
    method: request.method, path: request.path, body: request.body, grantedBy: access.principal.buPrincipal ?? 'anonymous'
  });
  const pruned = (body.pruned as { role: string; coveredBy: string }[] | undefined) ?? [];
  const dropped = pruned.length ? `; dropped ${pruned.map(({ role, coveredBy }) => `${role} (covered by ${coveredBy})`).join(', ')}` : '';
  if (status === 200 && Array.isArray(body.roles) && body.added !== undefined) {
    audit.note(`roles=${(body.roles as string[]).join(',') || 'none'}${dropped}`);
  }
  if (status === 200 && Array.isArray(body.granted)) {
    const roles = `roles=${(body.roles as string[]).join(',')}`;
    for (const person of body.granted as string[]) {
      await audit.record({ action: 'access:admin', decision: 'ALLOWED', outcome: 'SUCCEEDED', target: person, detail: `${roles} (bulk)` });
    }
    const unchanged = body.unchanged as UnchangedPerson[];
    audit.note(`bulk ${roles}${dropped}; granted ${(body.granted as string[]).length}`
      + (unchanged.length ? `; left as they were ${unchanged.length}: ${unchanged.map(({ buPrincipal, roles: held }) => `${buPrincipal} (${held.join(',')})`).join(', ')}` : ''));
  }
  return jsonResponse(status, body);
}

/** GET /api/audit?cursor&limit&principal&action: the audit trail, newest first, a page at a time */
async function handleAudit(queryParams: { [key: string]: string }): Promise<LambdaFunctionUrlResult> {
  const { cursor, limit, principal, action } = queryParams;
  try {
    return jsonResponse(200, await ServiceProvider.getAuditStore().list({
      cursor: cursor || undefined,
      limit: limit === undefined || limit === '' ? undefined : Number(limit),
      buPrincipal: principal || undefined,
      action: action || undefined
    }));
  } catch (error) {
    if (error instanceof AuditError) {
      return jsonResponse(400, { error: error.message, code: error.code });
    }
    throw error;
  }
}

/** GET /api/me: who the app takes the request to be, and what they may do. Needs only sign-in */
async function handleMe(access: RequestAccess): Promise<LambdaFunctionUrlResult> {
  const { principal, authorizer, publicMode, viewedAs, mayImpersonate } = access;
  await recordProfile(access);
  const { buPrincipal, eppn, mail, displayName } = principal;
  return jsonResponse(200, {
    signedIn: !principal.isAnonymous,
    ...(buPrincipal && { user: { buPrincipal, eppn, mail, displayName } }),
    // The roles in force: the impersonated person's while impersonating
    ...await authorizer.effectivePermissions(),
    mayImpersonate,
    ...(viewedAs && { viewedAs: await personLabel(viewedAs.buPrincipal!) }),
    publicMode
  });
}

/** A person as the top bar and /api/me name them: their buPrincipal, and their name if they have signed in here */
async function personLabel(buPrincipal: string): Promise<{ buPrincipal: string; label: string; displayName?: string }> {
  let profile;
  try {
    profile = await ServiceProvider.getRoleAssignmentStore().getProfile(buPrincipal);
  } catch (error) {
    console.warn(`Couldn't read the profile of ${buPrincipal}: ${error instanceof Error ? error.message : error}`);
  }
  const displayName = profile?.displayName;
  return { buPrincipal, label: displayName || buPrincipal, ...(displayName && { displayName }) };
}

/**
 * Impersonation, behind the gate (starting needs the user's own access:impersonate; stopping, only sign-in):
 * `POST /api/impersonation` `{ principal }` starts it (viewing only, until stopped); `DELETE` stops it. Both audited.
 */
async function handleImpersonation(request: Request, access: RequestAccess, audit: AuditTrail): Promise<LambdaFunctionUrlResult> {
  if (request.method === 'DELETE') {
    if (access.viewedAs) {
      await audit.record({ action: 'access:impersonate', decision: 'ALLOWED', outcome: 'SUCCEEDED', target: access.viewedAs.buPrincipal, detail: 'stopped' });
    }
    const response = jsonResponse(200, { impersonating: null });
    return { ...response, headers: { ...response.headers, 'Set-Cookie': Impersonation.clearCookieValue() } };
  }
  let input: unknown;
  try {
    input = JSON.parse(request.body || '').principal;
  } catch {
    return jsonResponse(400, { error: 'The request body must be JSON: { "principal": "..." }', code: 'INVALID_REQUEST' });
  }
  const resolution = PrincipalResolver.resolve(input);
  if (!resolution.ok) {
    return jsonResponse(400, { error: resolution.reason, code: 'INVALID_PRINCIPAL' });
  }
  const refusal = Impersonation.startRefusal(access.principal, resolution.buPrincipal);
  if (refusal) {
    return jsonResponse(400, { error: refusal, code: 'INVALID_PRINCIPAL' });
  }
  const person = await personLabel(resolution.buPrincipal);
  const roles = await ServiceProvider.getRoleAssignmentStore().getRoles(resolution.buPrincipal);
  await audit.record({ action: 'access:impersonate', decision: 'ALLOWED', outcome: 'SUCCEEDED', target: person.buPrincipal, detail: 'started' });
  const response = jsonResponse(200, { impersonating: { ...person, roles } });
  return { ...response, headers: { ...response.headers, 'Set-Cookie': Impersonation.setCookie(person.buPrincipal) } };
}

/** Keep what the signed-in user's token says of them, so the Access page can show who people are. Never fails the request */
async function recordProfile(access: RequestAccess): Promise<void> {
  if (access.publicMode || access.principal.isAnonymous) {
    return;
  }
  try {
    await ServiceProvider.getRoleAssignmentStore().recordProfile(access.principal);
  } catch (error) {
    console.warn(`Couldn't record the profile of ${access.principal.buPrincipal}: ${error instanceof Error ? error.message : error}`);
  }
}

export function jsonResponse(statusCode: number, body: unknown): LambdaFunctionUrlResult {
  return { statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

export function htmlResponse(statusCode: number, body: string): LambdaFunctionUrlResult {
  return { statusCode, headers: { 'Content-Type': 'text/html; charset=utf-8' }, body };
}
