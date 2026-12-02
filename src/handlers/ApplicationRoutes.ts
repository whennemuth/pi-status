/**
 * The application routes, behind the gate (RoutePermissions decides which action each needs; the workflow rules then
 * decide per application). Each answer about an application carries what the viewer may do with it, so the page shows
 * only those controls.
 *
 *   GET    /api/applications                       the applications the viewer may see
 *   POST   /api/applications                       start a draft { applicantBuid | forMyself | notFound }
 *   GET    /api/applications/{id}                  one application, with what the viewer may do
 *   PUT    /api/applications/{id}                  edit a draft or a returned application
 *   DELETE /api/applications/{id}                  delete a draft that was never submitted
 *   POST   /api/applications/{id}/actions/{action} submit, endorse, decline, approve, ... { reason, note, ... }
 *   GET    /api/applications/{id}/route-from-plate?plate=  a route change proposal with another plate swapped in
 *   GET    /api/form-definition                    the form, the category labels, the units, the condition picklist and
 *                                                  the plate roles (for requirements, conditions and route changes)
 *   GET    /api/people/search?q=                   people by name or BUID
 *   GET    /api/precheck?buid=                     the eligibility pre-check
 */
import { CATEGORY_LABELS } from '../domain/Application';
import { lockedLabels } from '../domain/Configuration';
import { CURRENT_FORM, FORMS } from '../domain/FormDefinition';
import { APPLICATION_ACTIONS, ApplicationAction, Viewer } from '../domain/Workflow';
import { RequestAccess } from '../platform/authorization/RequestGate';
import { LambdaFunctionUrlResult } from '../platform/handlers/LambdaTypes';
import { Request } from '../platform/services/Request';
import { ServiceProvider } from '../services/ServiceProvider';
import { ServiceError } from '../services/ServiceTypes';

const json = (statusCode: number, body: unknown): LambdaFunctionUrlResult =>
  ({ statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

const STATUS_OF: Record<ServiceError['code'], number> = { NOT_FOUND: 404, FORBIDDEN: 403, INVALID: 400 };

/** Who is asking: the impersonated person while impersonating (whose view it is), with what their roles allow */
export const viewerOf = async (access: RequestAccess): Promise<Viewer> => {
  const person = access.viewedAs ?? access.principal;
  const buPrincipal = person.buPrincipal ?? 'anonymous';
  const { actions } = await access.authorizer.effectivePermissions();
  const directory = ServiceProvider.getDirectoryService();
  return {
    buPrincipal,
    actions,
    submitterFor: await directory.submitterUnits(buPrincipal),
    delegateFor: await directory.delegateFor(buPrincipal),
    chairFor: await directory.chairUnits(buPrincipal),
    impersonating: !!access.viewedAs
  };
};

const parseBody = (body: string | null): Record<string, any> => {
  if (!body) return {};
  const parsed = JSON.parse(body);
  if (!parsed || typeof parsed !== 'object') throw new ServiceError('The request body must be a JSON object', 'INVALID');
  return parsed;
};

const APPLICATION_PATH = /^\/api\/applications\/([A-Z0-9-]+)(?:\/actions\/([a-z-]+))?$/;
const ROUTE_FROM_PLATE_PATH = /^\/api\/applications\/([A-Z0-9-]+)\/route-from-plate$/;

/** Answer an application route, or undefined if the path isn't one */
export async function answerApplicationRoute(request: Request, access: RequestAccess): Promise<LambdaFunctionUrlResult | undefined> {
  const { path, method } = request;
  const isApplicationPath = path === '/api/applications' || APPLICATION_PATH.test(path) || ROUTE_FROM_PLATE_PATH.test(path)
    || ['/api/form-definition', '/api/people/search', '/api/precheck'].includes(path);
  if (!isApplicationPath) {
    return undefined;
  }
  try {
    if (path === '/api/form-definition') {
      const units = await ServiceProvider.getDirectoryService().units();
      const config = ServiceProvider.getConfigurationService().current();
      return json(200, {
        form: CURRENT_FORM, forms: FORMS, categories: CATEGORY_LABELS, units,
        conditions: config.conditions, buffet: config.plates.buffet, lockedRoles: lockedLabels(config),
        plates: config.plates.plates.map(({ id, name }) => ({ id, name }))
      });
    }
    if (path === '/api/people/search') {
      return json(200, { people: await ServiceProvider.getPeopleService().search(request.queryParams.q ?? '') });
    }
    if (path === '/api/precheck') {
      return json(200, { precheck: await ServiceProvider.getPeopleService().precheck(request.queryParams.buid ?? '') });
    }

    const applications = ServiceProvider.getApplicationService();
    const viewer = await viewerOf(access);
    if (path === '/api/applications') {
      return method === 'POST'
        ? json(201, await applications.create(parseBody(request.body), viewer))
        : json(200, { applications: await applications.list(viewer) });
    }

    const fromPlate = path.match(ROUTE_FROM_PLATE_PATH);
    if (fromPlate) {
      return json(200, { route: await applications.routeFromPlate(fromPlate[1], request.queryParams.plate ?? '', viewer) });
    }
    const [, id, action] = path.match(APPLICATION_PATH)!;
    if (action) {
      if (!(APPLICATION_ACTIONS as readonly string[]).includes(action)) {
        return json(404, { error: `No action ${action}`, code: 'NOT_FOUND' });
      }
      return json(200, await applications.act(id, action as ApplicationAction, parseBody(request.body), viewer));
    }
    switch (method) {
      case 'PUT': return json(200, await applications.update(id, parseBody(request.body), viewer));
      case 'DELETE': await applications.remove(id, viewer); return json(200, { deleted: id });
      default: return json(200, await applications.get(id, viewer));
    }
  } catch (error) {
    if (error instanceof ServiceError) {
      return json(STATUS_OF[error.code], { error: error.message, message: error.message, code: error.code });
    }
    if (error instanceof SyntaxError) {
      return json(400, { error: 'The request body must be JSON', code: 'INVALID' });
    }
    throw error;
  }
}
