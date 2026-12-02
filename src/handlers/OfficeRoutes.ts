/**
 * The routes beyond one application, behind the gate (RoutePermissions decides which action each needs; the services
 * then decide per person or per item):
 *
 *   GET  /api/status/search?q=                people the viewer may look up, with their status
 *   GET  /api/status/{buid}                   one person's PI status, grants and applications
 *   POST /api/status/{buid}/renew             start a renewal (a new draft) { }
 *   POST /api/status/{buid}/revoke            revoke the current grant { reason }
 *   POST /api/status/{buid}/resync            write the status to Huron again
 *   GET  /api/workspace                       the Office of Research's lists: Huron writes waiting, emails sent
 *   GET  /api/reports                         the reports
 *   GET  /api/configuration                   every configuration kind, with its version
 *   PUT  /api/configuration/{kind}            save one kind as a whole
 *   GET  /api/orgs/search?q=                  organizations (stub)
 *   GET  /api/orgs/{code}/ancestors           an organization and those above it (stub)
 *   GET  /api/approvers/resolve?applicant=    who an application for this person goes to (stub) &category=&approvalType=
 *   GET  /api/hrs/awards/search?q=            HRS proposal and award lookup: not implemented yet
 *   POST /api/invitations                     invite someone without BU credentials: not implemented yet
 */
import { Application, Category } from '../domain/Application';
import { ConfigurationKind, choosePlate } from '../domain/Configuration';
import { RequestAccess } from '../platform/authorization/RequestGate';
import { LambdaFunctionUrlResult } from '../platform/handlers/LambdaTypes';
import { Request } from '../platform/services/Request';
import { ServiceProvider } from '../services/ServiceProvider';
import { ServiceError } from '../services/ServiceTypes';
import { viewerOf } from './ApplicationRoutes';

const json = (statusCode: number, body: unknown): LambdaFunctionUrlResult =>
  ({ statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

const STATUS_OF: Record<ServiceError['code'], number> = { NOT_FOUND: 404, FORBIDDEN: 403, INVALID: 400 };

const parseBody = (body: string | null): Record<string, any> => {
  if (!body) return {};
  const parsed = JSON.parse(body);
  if (!parsed || typeof parsed !== 'object') throw new ServiceError('The request body must be a JSON object', 'INVALID');
  return parsed;
};

/** A stub the specifications call for, answered honestly */
const notImplemented = (what: string, design: string) =>
  json(501, { error: 'Not implemented yet', message: `Not implemented yet: ${what}. ${design}`, code: 'NOT_IMPLEMENTED' });

export const STATUS_PATH = /^\/api\/status\/([A-Z0-9-]+)(?:\/(renew|revoke|resync))?$/;
export const CONFIGURATION_PATH = /^\/api\/configuration\/([a-z]+)$/;
export const ANCESTORS_PATH = /^\/api\/orgs\/([A-Z0-9-]+)\/ancestors$/;

const EXACT = ['/api/status/search', '/api/workspace', '/api/reports', '/api/configuration', '/api/orgs/search', '/api/approvers/resolve', '/api/hrs/awards/search', '/api/invitations'];

/** Answer one of these routes, or undefined if the path isn't one */
export async function answerOfficeRoute(request: Request, access: RequestAccess): Promise<LambdaFunctionUrlResult | undefined> {
  const { path, method, queryParams } = request;
  if (!EXACT.includes(path) && !STATUS_PATH.test(path) && !CONFIGURATION_PATH.test(path) && !ANCESTORS_PATH.test(path)) {
    return undefined;
  }
  try {
    if (path === '/api/hrs/awards/search') {
      return notImplemented('the HRS proposal and award lookup', 'Enter the project\'s end date by hand for now.');
    }
    if (path === '/api/invitations') {
      return notImplemented('invitations', 'An invitation will be a link with a one-time code, tied to one email address and one application, expiring and revocable.');
    }
    if (path === '/api/orgs/search') {
      return json(200, { organizations: await ServiceProvider.getOrganizationService().search(queryParams.q ?? ''), stub: true });
    }
    const ancestors = path.match(ANCESTORS_PATH);
    if (ancestors) {
      return json(200, { organizations: await ServiceProvider.getOrganizationService().ancestors(ancestors[1]), stub: true });
    }

    const viewer = await viewerOf(access);
    if (path === '/api/approvers/resolve') {
      return json(200, await resolveApprovers(queryParams.applicant ?? '', queryParams.category as Category, queryParams.approvalType as Application['approvalType']));
    }
    if (path === '/api/status/search') {
      return json(200, { people: await ServiceProvider.getStatusService().search(queryParams.q ?? '', viewer) });
    }
    const status = path.match(STATUS_PATH);
    if (status) {
      const [, buid, action] = status;
      const service = ServiceProvider.getStatusService();
      switch (action) {
        case 'renew': return json(201, await service.renew(buid, viewer));
        case 'revoke': return json(200, await service.revoke(buid, parseBody(request.body).reason, viewer));
        case 'resync': return json(200, await service.resync(buid, viewer));
        default: return json(200, await service.person(buid, viewer));
      }
    }
    if (path === '/api/workspace') {
      return json(200, {
        huronWaiting: await ServiceProvider.getStatusService().huronWaiting(viewer),
        notifications: await ServiceProvider.getNotificationService().list(),
        huronAlertDays: ServiceProvider.getConfigurationService().current().durations.huronAlertDays
      });
    }
    if (path === '/api/reports') {
      return json(200, await ServiceProvider.getReportService().report(viewer));
    }
    if (path === '/api/configuration') {
      return json(200, await ServiceProvider.getConfigurationService().get());
    }
    const configuration = path.match(CONFIGURATION_PATH);
    if (configuration && method === 'PUT') {
      const { value } = parseBody(request.body);
      return json(200, await ServiceProvider.getConfigurationService().save(configuration[1] as ConfigurationKind, value, viewer));
    }
    return json(405, { error: 'Method not allowed', code: 'INVALID' });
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

/**
 * Who an application for this person would go to (stubbed: from the sample approver directory and organizations;
 * the real one walks Huron's organization tree up from the person's department in BU's HR records)
 */
async function resolveApprovers(buid: string, category?: Category, approvalType?: Application['approvalType']) {
  const person = await ServiceProvider.getPeopleService().get(buid);
  if (!person) throw new ServiceError('No such person', 'NOT_FOUND');
  const directory = ServiceProvider.getDirectoryService();
  const unit = await directory.unit(person.unit ?? '');
  if (!unit) throw new ServiceError(`${person.name} isn't in a department or center that submits applications`, 'INVALID');
  const precheck = await ServiceProvider.getPeopleService().precheck(buid);
  const facts = { category: category || precheck.category, approvalType: approvalType || undefined };
  const config = ServiceProvider.getConfigurationService().current();
  const plate = choosePlate(config, { ...facts, unitType: unit.type, campus: unit.campus });
  const route = directory.routeFor({ unit: unit.code, ...facts } as Application);
  return { unit, plate: plate.name, route, stub: true };
}
