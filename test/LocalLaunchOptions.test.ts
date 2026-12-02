import { LOCAL_SIGN_IN, LOCAL_SIGN_IN_HEADERS, LocalLaunchOptions, ROLE_NAMES } from '../scripts/LocalLaunchOptions';
import { StaticRoleCatalog } from '../src/platform/authorization/RoleCatalog';

describe('the local launch options', () => {
  it('defaults to bugs with their sample roles, signed in, offline', () => {
    const options = new LocalLaunchOptions({}, []);
    const { variables } = options.environment();
    expect(variables).toMatchObject({
      USER_PRINCIPAL: 'bugs', LOCAL_OFFLINE: 'true', [LOCAL_SIGN_IN]: 'true', ...LOCAL_SIGN_IN_HEADERS
    });
    expect(variables.USER_ROLES).toBeUndefined();
  });

  it('takes the user and roles from the flags over the settings', () => {
    const options = new LocalLaunchOptions({ USER_PRINCIPAL: 'bugs', USER_ROLES: 'Admin' }, ['--user', 'Porky', '--roles', 'Submitter,Reviewer']);
    expect(options.user).toBe('porky');
    expect(options.roles).toEqual(['Submitter', 'Reviewer']);
  });

  it('runs in public mode without the sign-in headers', () => {
    const { variables, unset } = new LocalLaunchOptions({}, ['--auth', 'none']).environment();
    expect(variables[LOCAL_SIGN_IN]).toBe('false');
    expect(Object.keys(variables)).not.toContain('APP_LOGIN_HEADER');
    expect(unset).toEqual(expect.arrayContaining(Object.keys(LOCAL_SIGN_IN_HEADERS)));
  });

  it('accepts none for no role but the implicit one, and refuses unknown roles and flags', () => {
    expect(new LocalLaunchOptions({}, ['--roles', 'none']).roles).toEqual([]);
    expect(() => new LocalLaunchOptions({}, ['--roles', 'Operator'])).toThrow(/unknown role/);
    expect(() => new LocalLaunchOptions({}, ['--landscape', 'x'])).toThrow(/Unknown flag/);
    expect(() => new LocalLaunchOptions({}, ['--online'])).toThrow(/offline/);
  });

  it('knows exactly the catalog\'s assignable roles', () => {
    const assignable = new StaticRoleCatalog().listRoles().map(role => role.name).filter(name => name !== StaticRoleCatalog.IMPLICIT_ROLE);
    expect(ROLE_NAMES).toEqual(assignable);
  });
});
