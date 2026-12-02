import { RequestGate } from '../src/platform/authorization/RequestGate';
import { InMemoryRoleAssignmentStore } from '../src/platform/authorization/RoleAssignmentStore';
import { StaticRoleCatalog } from '../src/platform/authorization/RoleCatalog';
import { RoutePermissions } from '../src/platform/authorization/RoutePermissions';

const claimsOf = (buPrincipal: string) => ({ buPrincipal: [buPrincipal] });

const gateWith = (roles: { [buPrincipal: string]: string[] }) =>
  new RequestGate(new InMemoryRoleAssignmentStore(roles), new StaticRoleCatalog());

describe('the request gate', () => {
  const gate = gateWith({ admin: ['Admin'], submitter: ['Submitter'] });

  it('lets anyone signed in ask who they are, and gives everyone the implicit Preparer role', async () => {
    const { access, refusal } = await gate.check({ method: 'GET', path: '/api/me', publicMode: false, claims: claimsOf('someone') });
    expect(refusal).toBeUndefined();
    const me = await access.authorizer.effectivePermissions();
    expect(me.roles.map(role => role.name)).toEqual(['Preparer']);
    expect(me.actions).toEqual(['application:prepare']);
  });

  it('refuses the Access routes to anyone without access:admin', async () => {
    const { refusal } = await gate.check({ method: 'GET', path: '/api/access/roles', publicMode: false, claims: claimsOf('submitter') });
    expect(refusal?.status).toBe(403);
    expect(refusal?.body).toMatchObject({ error: 'FORBIDDEN', action: 'access:admin', roles: ['Preparer', 'Submitter'] });
  });

  it('allows the Access routes to an Admin', async () => {
    const { refusal } = await gate.check({ method: 'GET', path: '/api/access/roles', publicMode: false, claims: claimsOf('admin') });
    expect(refusal).toBeUndefined();
  });

  it('refuses an API route with no mapping, even to an Admin', async () => {
    const { refusal } = await gate.check({ method: 'GET', path: '/api/not-a-route', publicMode: false, claims: claimsOf('admin') });
    expect(refusal?.status).toBe(403);
  });

  it('refuses everything but /api/me to someone not signed in', async () => {
    const { refusal } = await gate.check({ method: 'GET', path: '/api/audit', publicMode: false, claims: undefined });
    expect(refusal?.status).toBe(403);
  });

  it('opens PI status lookups to anyone signed in (the service decides per person), and revoking only to the Office of Research', async () => {
    const lookup = await gate.check({ method: 'GET', path: '/api/status/U12345678', publicMode: false, claims: claimsOf('someone') });
    expect(lookup.refusal).toBeUndefined();
    const revoke = await gate.check({ method: 'POST', path: '/api/status/U12345678/revoke', publicMode: false, claims: claimsOf('submitter') });
    expect(revoke.refusal?.body).toMatchObject({ action: 'application:administer' });
  });

  it('keeps the configuration, the reports and the workspace to the roles that use them', async () => {
    const refused = async (method: string, path: string) =>
      (await gate.check({ method, path, publicMode: false, claims: claimsOf('submitter') })).refusal?.body;
    expect(await refused('PUT', '/api/configuration/plates')).toMatchObject({ action: 'configuration:edit' });
    expect(await refused('GET', '/api/reports')).toMatchObject({ action: 'reports:read' });
    expect(await refused('GET', '/api/workspace')).toMatchObject({ action: 'application:administer' });
    // A method the route doesn't serve is answered 405, asking for no role
    expect(await refused('GET', '/api/configuration/plates')).toMatchObject({ error: 'Method not allowed' });
  });

  it('maps every route to an action the catalog grants to someone', () => {
    const catalog = new StaticRoleCatalog();
    const granted = new Set(catalog.listRoles().flatMap(role => role.actions()));
    const actions = [
      ...Object.values(RoutePermissions.ROUTES).flatMap(methods => Object.values(methods)),
      ...RoutePermissions.PREFIXES.flatMap(({ methods }) => Object.values(methods)),
      ...RoutePermissions.PATTERNS.flatMap(({ methods }) => Object.values(methods))
    ].flatMap(permission => permission.kind === 'action' ? [permission.action] : []);
    actions.forEach(action => expect(granted).toContain(action));
  });
});
