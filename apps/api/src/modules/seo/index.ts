import type { Router } from 'express';

import type { Container } from '../../container.js';
import { processingRestrictions } from '../privacy/index.js';
import { profileSitemap } from '../profiles/index.js';
import { projectSitemap } from '../projects/index.js';

import { SitemapService } from './application/sitemaps.service.js';
import { sitemapRoutes } from './http/sitemaps.routes.js';

// SEO module (PP1.14-S04, D-593): the sitemap index and the profiles and projects sitemaps. It
// only reads other modules through their index files, and nothing imports it.

export function sitemapService(container: Pick<Container, 'prisma' | 'config'>): SitemapService {
  const profiles = profileSitemap(container);
  const restrictions = processingRestrictions(container);
  return new SitemapService({
    appOrigin: container.config.APP_ORIGIN,
    sources: {
      // Left out like search and suggestions leave them out (D-593 Q-2).
      profiles: async (limit) => profiles(limit, await restrictions.restrictedIds()),
      projects: projectSitemap(container),
    },
  });
}

export function register(container: Container, router: Router): void {
  router.use(sitemapRoutes(sitemapService(container)));
}
