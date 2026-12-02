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
