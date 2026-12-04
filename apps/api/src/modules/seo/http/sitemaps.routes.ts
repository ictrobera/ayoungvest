import { Router, type Response } from 'express';

import type { SitemapService } from '../application/sitemaps.service.js';

// Sitemap routes (PP1.14-S04, D-593), public, for crawlers through the web's relay. Built on
// request; shared caches may keep them an hour, as the opportunities sitemap (D-430).
export function sitemapRoutes(sitemaps: SitemapService): Router {
  const router = Router();
  const send = (body: string, res: Response) => {
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.type('application/xml').send(body);
  };
  router.get('/sitemaps/index.xml', (_req, res) => send(sitemaps.index(), res));
  router.get('/sitemaps/profiles.xml', async (_req, res) => send(await sitemaps.profiles(), res));
  router.get('/sitemaps/projects.xml', async (_req, res) => send(await sitemaps.projects(), res));
  return router;
}
