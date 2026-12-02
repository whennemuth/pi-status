/**
 * Starts the local server (src/platform/local/LocalServer.ts) at http://localhost:3000/, offline, on in-memory
 * stand-in services, with the settings in scripts/LocalLaunch.env if there is one (git-ignored; see
 * LocalLaunch.env.example) and the flags given after `--` (see LocalLaunchOptions.ts):
 *
 *   npm run dev                          signed in as bugs, an Admin
 *   npm run dev -- --user porky --roles Submitter
 *   npm run dev -- --auth none           public mode
 *   npm run dev:watch                    the same, restarting when a TypeScript file changes
 *
 * Templates, CSS and page scripts are read from their files on every page load, so changing them needs only a reload.
 * With the local sign-in (LocalSignIn.ts) in front of the handler, every request arrives signed in as the local user,
 * as the edge functions would sign them in.
 *
 * Adapted from integration-huron-person-fargate/dashboard/scripts/LocalLaunch.ts, without the deployed-Lambda lookup
 * (added with the first deployment) and with tsx's watch mode in place of nodemon. TypeScript rather than a shell
 * script because npm runs scripts in cmd.exe on Windows.
 */
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { parse } from 'dotenv';
import { LOCAL_SIGN_IN, LocalLaunchOptions } from './LocalLaunchOptions';
import type { LocalRequestDecorator } from '../src/platform/local/LocalServer';

export const ENV_FILE = join(__dirname, 'LocalLaunch.env');

const readSettings = (): Record<string, string> => existsSync(ENV_FILE) ? parse(readFileSync(ENV_FILE)) : {};

/**
 * Start the server, with the local sign-in in front of its handler if the environment asks for it. Required, not
 * imported: the server's modules read some variables when they load.
 */
const startServer = (): void => {
  const { startLocalServer } = require('../src/platform/local/LocalServer') as typeof import('../src/platform/local/LocalServer');
  let requestDecorator: LocalRequestDecorator | undefined;
  if (process.env[LOCAL_SIGN_IN] === 'true') {
    const { LocalSignIn } = require('./LocalSignIn') as typeof import('./LocalSignIn');
    const localSignIn = LocalSignIn.fromEnvironment(process.env);
    // The handler verifies sign-in tokens (ClaimsReader): this server's are signed with the local sign-in's key pair
    process.env.JWT_PUBLIC_KEY = localSignIn.publicKey;
    console.log(`Local sign-in: every request is signed in as ${localSignIn.userName}, with role(s) ${process.env.USER_ROLES ?? "from the sample data"} ` +
      '(and the implicit Preparer)');
    requestDecorator = localSignIn;
  } else {
    console.log('Public mode: no sign-in, and every action is allowed but impersonation');
  }
  startLocalServer({ requestDecorator });
};

export const launch = (args: string[]): void => {
  const options = new LocalLaunchOptions(readSettings(), args);
  const { variables, unset } = options.environment();
  unset.forEach(name => { delete process.env[name]; });
  Object.assign(process.env, variables);
  console.log(`Local launch: offline (in-memory services, no AWS access); sign-in: ${options.authentication}`);
  startServer();
};

if (require.main === module) {
  try {
    launch(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
