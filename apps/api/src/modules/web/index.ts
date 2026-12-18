import type { Router } from 'express';

import type { Container } from '../../container.js';
import { opportunityMetaService } from '../opportunities/index.js';
import { profileMeta } from '../profiles/index.js';
import { projectMeta } from '../projects/index.js';

import { previewRoutes, robotsRoutes } from './http/web.routes.js';
import { webDist } from './infrastructure/web-dist.js';

export { siteAliases } from './http/web.routes.js';
export { siteFiles } from './http/site-files.js';
export { webDist } from './infrastructure/web-dist.js';

// The site's own paths served by the API (PP1.14-Y5, D-666): robots.txt always; the link-preview
// pages only where the API shares the web's domain and folder (WEB_DIST_DIR, Yegara). On Cloudflare
// Pages the edge Functions do both until Y7.
export function register(container: Container, router: Router): void {
  const { config } = container;
  router.use(robotsRoutes(config.APP_ORIGIN));
  if (!config.WEB_DIST_DIR) return;
  const opportunities = opportunityMetaService(container);
  router.use(
    previewRoutes({
      appOrigin: config.APP_ORIGIN,
      dist: webDist(config.WEB_DIST_DIR),
      previews: {
        u: profileMeta(container),
        projects: projectMeta(container),
        opportunities: (id) => opportunities.get(id.toLowerCase()),
      },
      onPreviewError: (error, kind) =>
        container.logger.warn({ err: error, kind }, 'link preview failed'),
    }),
  );
}
