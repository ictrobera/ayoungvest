import type { OpportunityMetaDto, ProfileMeta, ProjectMetaDto } from '@ayoungvest/shared';
import { Router, type RequestHandler } from 'express';

import { NotFoundError } from '../../../shared/application/errors.js';
import {
  defaultDescription,
  opportunityTags,
  PREVIEW_KINDS,
  profileTags,
  projectTags,
  robotsTxt,
  tagPage,
  type PreviewKind,
  type Tags,
} from '../application/link-preview.js';
import type { WebDist } from '../application/ports.js';
import { SITE_REWRITES } from '../site-paths.js';

// The site's own paths on Yegara, where the web and the API share a domain (PP1.14-Y5, D-666).
// LiteSpeed rewrites them into /api (public_html/.htaccess); siteAliases maps the same paths
// (SITE_REWRITES) in case the app is handed the original address instead.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Previews = {
  u: (id: string) => Promise<ProfileMeta>;
  projects: (id: string) => Promise<ProjectMetaDto>;
  opportunities: (id: string) => Promise<OpportunityMetaDto>;
};

export function robotsRoutes(appOrigin: string): Router {
  const router = Router();
  router.get('/web/robots.txt', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.type('text/plain').send(robotsTxt(appOrigin));
  });
  return router;
}

export function previewRoutes(deps: {
  appOrigin: string;
  dist: WebDist;
  previews: Previews;
  /** A preview lookup failed; the page opens with the generic tags. */
  onPreviewError: (error: unknown, kind: PreviewKind) => void;
}): Router {
  const router = Router();
  router.get('/web/pages/:kind/:id', async (req, res) => {
    const kind = req.params.kind as PreviewKind;
    const id = String(req.params.id);
    if (!PREVIEW_KINDS.includes(kind) || !UUID.test(id)) {
      throw new NotFoundError();
    }
    const [html, headers] = await Promise.all([deps.dist.index(), deps.dist.headers()]);
    // A release that left out the web's files: a 500, reported like any other error.
    if (html === null || headers === null) throw new Error('web files missing in WEB_DIST_DIR');
    const pageUrl = `${deps.appOrigin}/${kind}/${id}`;
    let tags: Tags = null;
    try {
      tags =
        kind === 'u'
          ? profileTags(await deps.previews.u(id), pageUrl, defaultDescription(html))
          : kind === 'projects'
            ? projectTags(await deps.previews.projects(id), pageUrl)
            : opportunityTags(await deps.previews.opportunities(id), pageUrl);
    } catch (error) {
      // The page still opens with the generic tags; indexing fails closed.
      deps.onPreviewError(error, kind);
    }
    const page = tagPage(html, tags);
    // The web's headers, not the API's: its CSP would block the app (`default-src 'none'`).
    res.removeHeader('Content-Security-Policy');
    res.removeHeader('Content-Security-Policy-Report-Only');
    for (const [name, value] of Object.entries(headers)) res.setHeader(name, value);
    res.setHeader('Cache-Control', 'no-cache');
    if (!page.index) res.setHeader('X-Robots-Tag', 'noindex');
    res.type('html').send(page.html);
  });
  return router;
}

const ALIASES = SITE_REWRITES.map(
  ([pattern, target]) => [new RegExp(pattern.replace(/^\^/, '^/')), target] as const,
);

/**
 * Serves the site's paths when they reach the API unchanged: LiteSpeed decides which app gets a
 * request by the rewritten address, but may pass the app the address the browser asked for.
 */
export function siteAliases(): RequestHandler {
  return (req, _res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD') {
      const queryAt = req.url.indexOf('?');
      const path = queryAt === -1 ? req.url : req.url.slice(0, queryAt);
      for (const [pattern, target] of ALIASES) {
        if (pattern.test(path)) {
          req.url = path.replace(pattern, target) + (queryAt === -1 ? '' : req.url.slice(queryAt));
          break;
        }
      }
    }
    next();
  };
}
