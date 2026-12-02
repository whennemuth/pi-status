/**
 * Adapted from integration-huron-person-fargate/dashboard/src/LocalServer.ts (without its integration-config cache
 * override and CORS headers): runs the Lambda handler locally behind Express, turning each request into the Function
 * URL event the deployed Lambda receives. Started by scripts/LocalLaunch.ts (npm run dev).
 */
import express from 'express';
import { handler } from '../../handlers/AppHandler';
import { LambdaFunctionUrlEvent } from '../handlers/LambdaTypes';

/** A response the local server sends itself, without the Lambda handler */
export type LocalResponse = {
  statusCode: number;
  headers?: Record<string, string>;
  body: string;
};

/**
 * Stands in, locally, for what sits in front of the deployed Lambda (e.g. the sign-in edge functions): the local
 * launcher passes one to startLocalServer(). This module never imports one, so nothing local-only reaches the
 * Lambda bundle.
 */
export interface LocalRequestDecorator {
  /** Answer a request the deployed Lambda never sees (e.g. /logout), or return undefined to pass it on */
  respond?(path: string, query?: Record<string, string>): LocalResponse | undefined;
  /** Change the event before the Lambda handler gets it, as what sits in front of the Lambda would */
  decorate(event: { headers: { [name: string]: string } }): void;
}

let requestDecorator: LocalRequestDecorator | undefined;

const app = express();
const PORT = process.env.PORT || 3000;

// The handler reads the body as the Function URL passes it: a string
app.use(express.text({ type: '*/*', limit: '10mb' }));

/** An Express request as the Function URL event the deployed Lambda receives */
function transformRequest(req: express.Request): LambdaFunctionUrlEvent {
  const query = req.query as Record<string, string>;
  return {
    version: '2.0',
    routeKey: '$default',
    rawPath: req.path,
    rawQueryString: new URLSearchParams(query).toString(),
    // A copy: a request decorator may change it
    headers: { ...req.headers } as { [name: string]: string },
    queryStringParameters: Object.keys(query).length > 0 ? query : undefined,
    requestContext: {
      accountId: 'local-account',
      apiId: 'local-api-id',
      domainName: 'localhost',
      domainPrefix: 'local',
      http: {
        method: req.method,
        path: req.path,
        protocol: 'HTTP/1.1',
        sourceIp: req.ip || '127.0.0.1',
        userAgent: req.get('User-Agent') || ''
      },
      requestId: Math.random().toString(36).substring(7),
      routeKey: '$default',
      stage: 'local',
      time: new Date().toISOString(),
      timeEpoch: Date.now()
    },
    body: typeof req.body === 'string' && req.body.length ? req.body : undefined,
    pathParameters: undefined,
    isBase64Encoded: false
  };
}

// Every request goes to the Lambda handler, as the Function URL sends it
app.all('*', async (req, res) => {
  try {
    console.log(`${req.method} ${req.path}`);

    // A request the deployed Lambda never sees, answered by what stands in for the edge functions
    const local = requestDecorator?.respond?.(req.path, req.query as Record<string, string>);
    if (local) {
      res.status(local.statusCode).set(local.headers ?? {}).send(local.body);
      return;
    }

    const lambdaEvent = transformRequest(req);
    requestDecorator?.decorate(lambdaEvent);

    const result = await handler(lambdaEvent);
    Object.entries(result.headers ?? {}).forEach(([key, value]) => {
      if (value !== undefined && value !== '') {
        res.set(key, `${value}`);
      }
    });
    res.status(result.statusCode).send(result.body ?? '');
  } catch (error) {
    console.error('Local server error:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * Start the server.
 * @param options.requestDecorator What stands in for the edge functions (e.g. the local launcher's local sign-in)
 */
export const startLocalServer = async (options: { requestDecorator?: LocalRequestDecorator } = {}) => {
  requestDecorator = options.requestDecorator;
  app.listen(PORT, () => {
    console.log(`PI Status running locally at http://localhost:${PORT}/`);
  });
};

// Run directly (npx tsx src/platform/local/LocalServer.ts), it starts with the shell's environment and nothing in
// front of the handler; npm run dev starts it through scripts/LocalLaunch.ts instead.
if (require.main === module) {
  startLocalServer();
}

export default app;
