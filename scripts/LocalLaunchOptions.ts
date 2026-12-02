/**
 * Decides how the local server runs, from scripts/LocalLaunch.env (optional) and the command-line flags, without
 * side effects (so it can be tested). A smaller version of
 * integration-huron-person-fargate/dashboard/scripts/LocalLaunchOptions.ts: offline only for now. Running against a
 * deployed landscape (looking up its Lambda's environment) comes with the first deployment.
 *
 * Flags, after `npm run dev --`:
 *   --auth <none|local>     public mode, or signed in as the local user (default: local)
 *   --user <buPrincipal>    the local user (default: USER_PRINCIPAL, else bugs)
 *   --roles <Role,...>      the local user's roles (none: only the implicit Preparer), in place of their
 *                           sample roles; default USER_ROLES, else the sample roles (bugs: Admin)
 *   --port <number>         default PORT, else 3000
 */

/** Set when the local sign-in stands in front of the handler */
export const LOCAL_SIGN_IN = 'LOCAL_SIGN_IN';

/** The headers the edge functions name to the app; set so the app runs signed in rather than in public mode */
export const LOCAL_SIGN_IN_HEADERS = { APP_LOGIN_HEADER: 'app-login', APP_LOGOUT_HEADER: 'app-logout' };

/** The roles --roles may name (StaticRoleCatalog's, not imported: nothing of the server may load before its environment is set) */
export const ROLE_NAMES = ['StatusViewer', 'Submitter', 'Reviewer', 'FinalApprover', 'ORStaffer', 'Admin'];

export type Authentication = 'none' | 'local';

export class LocalLaunchOptions {
  readonly authentication: Authentication;
  readonly user: string;
  /** The local user's roles, when given; otherwise they keep their sample roles */
  readonly roles?: string[];
  readonly port: string;

  constructor(private readonly settings: Record<string, string>, args: string[]) {
    const flags = LocalLaunchOptions.parseFlags(args);
    if ((flags.offline ?? settings.OFFLINE ?? 'true') !== 'true') {
      throw new Error('Only offline local runs are supported until the first deployment');
    }
    const authentication = flags.auth ?? settings.AUTHENTICATION ?? 'local';
    if (authentication !== 'none' && authentication !== 'local') {
      throw new Error(`--auth (AUTHENTICATION) must be none or local, not ${authentication}`);
    }
    this.authentication = authentication;
    this.user = (flags.user ?? settings.USER_PRINCIPAL ?? 'bugs').trim().toLowerCase();
    const roles = flags.roles ?? settings.USER_ROLES;
    this.roles = roles === undefined ? undefined : LocalLaunchOptions.parseRoles(roles);
    this.port = flags.port ?? settings.PORT ?? '3000';
  }

  /** The environment the server runs with */
  environment(): { variables: Record<string, string>; unset: string[] } {
    const variables: Record<string, string> = {
      ...this.settings,
      NODE_ENV: 'development',
      LOCAL_OFFLINE: 'true',
      LANDSCAPE: this.settings.LANDSCAPE || 'local',
      PORT: this.port,
      [LOCAL_SIGN_IN]: `${this.authentication === 'local'}`,
      USER_PRINCIPAL: this.user
    };

    delete variables.OFFLINE;
    delete variables.AUTHENTICATION;
    // Without roles given, the local user keeps their sample roles: clear any USER_ROLES the shell carries
    const unset: string[] = this.roles ? [] : ['USER_ROLES'];
    delete variables.USER_ROLES;
    if (this.roles) {
      variables.USER_ROLES = this.roles.join(',') || 'none';
    }
    if (this.authentication === 'local') {
      // The top bar offers the sample users to switch between
      Object.assign(variables, LOCAL_SIGN_IN_HEADERS, { APP_AUTHORIZATION: 'true', LOCAL_USER_SWITCHER: 'true' });
    } else {
      // Public mode: no sign-in headers, so the app authorizes everything but impersonation
      unset.push(...Object.keys(LOCAL_SIGN_IN_HEADERS));
      Object.keys(LOCAL_SIGN_IN_HEADERS).forEach(name => delete variables[name]);
    }
    return { variables, unset };
  }

  static parseRoles(value: string): string[] {
    const names = value.split(',').map(name => name.trim()).filter(Boolean);
    if (names.length === 1 && names[0].toLowerCase() === 'none') {
      return [];
    }
    const unknown = names.filter(name => !ROLE_NAMES.includes(name));
    if (unknown.length) {
      throw new Error(`--roles (USER_ROLES) names unknown role(s): ${unknown.join(', ')} (known: ${ROLE_NAMES.join(', ')}, or none)`);
    }
    return names;
  }

  static parseFlags(args: string[]): { auth?: string; user?: string; roles?: string; port?: string; offline?: string } {
    const flags: { auth?: string; user?: string; roles?: string; port?: string; offline?: string } = {};
    for (let i = 0; i < args.length; i++) {
      const flag = args[i];
      const value = (): string => {
        const next = args[++i];
        if (next === undefined || next.startsWith('--')) {
          throw new Error(`${flag} must be followed by a value`);
        }
        return next;
      };
      switch (flag) {
        case '--auth': flags.auth = value(); break;
        case '--user': flags.user = value(); break;
        case '--roles': flags.roles = value(); break;
        case '--port': flags.port = value(); break;
        case '--offline': flags.offline = 'true'; break;
        case '--online': flags.offline = 'false'; break;
        default: throw new Error(`Unknown flag ${flag} (known: --auth <none|local>, --user <buPrincipal>, --roles <Role,...>, --port <number>)`);
      }
    }
    return flags;
  }
}
