import express, { Router, type Express } from 'express';

import type { Container } from './container.js';
import { modules } from './modules/index.js';
import { siteAliases, siteFiles, webDist } from './modules/web/index.js';
import { errorHandler } from './shared/http/middleware/error-handler.js';
import { httpLogger } from './shared/http/middleware/http-logger.js';
import { notFound } from './shared/http/middleware/not-found.js';
import { requestId } from './shared/http/middleware/request-id.js';
import { webProxyClientIp } from './shared/http/middleware/web-proxy.js';
import { securityMiddleware } from './shared/http/security.js';

// Receives the composition root (PM0.2-S01); later slices add middleware and routes from it.
export function createApp(container: Container): Express {
  const app = express();
  app.disable('x-powered-by');
  // Proxy hops in front of the API, so req.ip is the client (PM0.2-S04; set per environment).
  app.set('trust proxy', container.config.TRUST_PROXY);

  app.use(requestId());
  // On Yegara the web's own paths (robots.txt, sitemaps, link previews) come to the API (D-666).
  const { WEB_DIST_DIR, WEB_SERVE_FILES, SESSION_COOKIE_NAME } = container.config;
  if (WEB_DIST_DIR) app.use(siteAliases());
  // In a cPanel Web App the API serves the site's files too, with the web's headers (D-677).
  if (WEB_DIST_DIR && WEB_SERVE_FILES) {
    app.use(
      siteFiles({
        dir: WEB_DIST_DIR,
        dist: webDist(WEB_DIST_DIR),
        sessionCookie: SESSION_COOKIE_NAME,
      }),
    );
  }
  // Work queued during a request (an email, an event) runs in a job tick once the response is
  // sent, so it never delays the response or runs before the request's transaction commits.
  app.use((_req, res, next) => {
    res.on('finish', () => container.jobTicker.flush());
    next();
  });
  // The web relay's visitor IP (D-416), before anything reads req.ip or logs the headers.
  app.use(webProxyClientIp(container.config.WEB_PROXY_SECRETS));
  app.use(httpLogger(container.logger));
  // helmet, CORS and the JSON body limit; body parsing runs before routing (400/413).
  app.use(securityMiddleware(container.config));

  // Feature modules (PM0.2-S07): each registers its routes on the /api/v1 router.
  const api = Router();
  for (const module of modules) module.register(container, api);
  app.use('/api/v1', api);

  // Must stay last: JSON 404 for unknown routes, then the §2.1 error envelope.
  app.use(notFound());
  app.use(errorHandler({ logger: container.logger, errorReporter: container.errorReporter }));

  return app;
}
