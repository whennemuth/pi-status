import { minifyScript } from '../scripts/BuildTemplates';
import { handler } from '../src/handlers/AppHandler';
import { LambdaFunctionUrlEvent } from '../src/platform/handlers/LambdaTypes';
import { DEFAULT_PAGE_GROUPS } from '../src/platform/handlers/PageNavigation';
import { TemplateService } from '../src/platform/services/TemplateService';
import { SCRIPTS } from '../src/platform/services/AssetManifest';
import { ServiceProvider } from '../src/services/ServiceProvider';

const event = (method: string, path: string): LambdaFunctionUrlEvent => ({
  version: '2.0', routeKey: '$default', rawPath: path, rawQueryString: '', headers: {},
  requestContext: {
    accountId: 'test', apiId: 'test', domainName: 'localhost', domainPrefix: 'local',
    http: { method, path, protocol: 'HTTP/1.1', sourceIp: '127.0.0.1', userAgent: 'jest' },
    requestId: 'test', routeKey: '$default', stage: 'test', time: '', timeEpoch: 0
  },
  isBase64Encoded: false
});

describe('the app handler (public mode, offline)', () => {
  beforeAll(() => {
    // Public mode: no sign-in headers named
    delete process.env.APP_LOGIN_HEADER;
    delete process.env.APP_LOGOUT_HEADER;
    process.env.LOCAL_OFFLINE = 'true';
    ServiceProvider.reset();
  });

  it('renders the page frame with every page in the sidebar', async () => {
    const response = await handler(event('GET', '/'));
    expect(response.statusCode).toBe(200);
    const pageIds = DEFAULT_PAGE_GROUPS.flatMap(group => group.pages.map(page => page.id));
    pageIds.forEach(id => {
      expect(response.body).toContain(`id="${id}-tab"`);
      expect(response.body).toContain(`id="${id}"`);
    });
  });

  it('answers /api/me', async () => {
    const response = await handler(event('GET', '/api/me'));
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body!)).toMatchObject({ publicMode: true });
  });

  it('answers 404 for an unknown page', async () => {
    expect((await handler(event('GET', '/nowhere'))).statusCode).toBe(404);
  });
});

describe('the page scripts', () => {
  it('each minify (terser parses them), in the manifest order', async () => {
    const scripts = TemplateService.getScripts();
    expect(scripts.map(script => script.name)).toEqual([...SCRIPTS]);
    for (const { name, code } of scripts) {
      expect((await minifyScript(name, code)).length).toBeGreaterThan(0);
    }
  });
});
