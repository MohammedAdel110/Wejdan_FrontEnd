import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import http from 'node:http';
import https from 'node:https';
import { join } from 'node:path';

const browserDistFolder = join(import.meta.dirname, '../browser');
const apiOrigin = (process.env['GALLERY_API_ORIGIN'] || 'https://localhost:5001').replace(
  /\/+$/,
  '',
);
const apiTimeoutMs = Number(process.env['GALLERY_API_TIMEOUT_MS'] || 2500);

const app = express();
const angularApp = new AngularNodeAppEngine();

/**
 * Same-origin `/api/*` proxy for SSR rendering and standalone Node SSR execution.
 * Resolves live backend requests cleanly and returns a fast 503 Problem Details payload
 * if the backend is unreachable during isolated SSR smoke tests.
 */
app.use('/api', (req, res) => {
  const targetUrl = new URL(`${apiOrigin}${req.originalUrl}`);
  const isHttps = targetUrl.protocol === 'https:';
  const isLocalTarget = targetUrl.hostname === 'localhost' || targetUrl.hostname === '127.0.0.1';
  const allowInsecureLocalTls =
    isHttps && isLocalTarget && process.env['NODE_ENV'] !== 'production';

  const forwardHeaders: Record<string, string> = {};
  for (const key of ['accept', 'accept-language', 'cookie', 'x-xsrf-token', 'x-correlation-id']) {
    const value = req.headers[key];
    if (typeof value === 'string' && value.length > 0) {
      forwardHeaders[key] = value;
    }
  }
  forwardHeaders['host'] = targetUrl.host;

  const client = isHttps ? https : http;
  const proxyReq = client.request(
    targetUrl,
    {
      method: req.method,
      headers: forwardHeaders,
      timeout: Number.isFinite(apiTimeoutMs) ? apiTimeoutMs : 2500,
      ...(allowInsecureLocalTls ? { rejectUnauthorized: false } : {}),
    },
    (proxyRes) => {
      const status = proxyRes.statusCode ?? 502;
      const contentType = proxyRes.headers['content-type'];
      if (contentType) {
        res.setHeader('content-type', contentType);
      }
      const correlationId = proxyRes.headers['x-correlation-id'];
      if (typeof correlationId === 'string') {
        res.setHeader('x-correlation-id', correlationId);
      }
      res.status(status);
      proxyRes.pipe(res);
    },
  );

  const sendUnavailable = () => {
    if (res.headersSent) {
      return;
    }
    res.status(503).type('application/problem+json').json({
      type: 'about:blank',
      title: 'Gallery API Unavailable',
      status: 503,
      code: 'NETWORK_ERROR',
      detail: 'Unable to reach the gallery API server.',
    });
  };

  proxyReq.on('timeout', () => {
    proxyReq.destroy();
    sendUnavailable();
  });

  proxyReq.on('error', () => {
    sendUnavailable();
  });

  if (req.method === 'GET' || req.method === 'HEAD') {
    proxyReq.end();
  } else {
    req.pipe(proxyReq);
  }
});

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) => (response ? writeResponseToNodeResponse(response, res) : next()))
    .catch(next);
});

/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }

    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);
