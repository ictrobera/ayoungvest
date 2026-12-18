import { join } from 'node:path';

import express, { Router, type Request, type Response } from 'express';

import type { WebDist } from '../application/ports.js';

// The web app's own files, served by the API when nothing in front of it does (PP1.14-Y8, D-677):
// cPanel's Web Apps run the app in a container behind a plain reverse proxy, so what
// public_html/.htaccess does for LiteSpeed (apps/web/edge/htaccess.ts) happens here instead, in the
// same order:
// - /api/* is left to the API, with its own headers;
// - the build's private files are a 404;
// - robots.txt, the sitemaps and the link previews were already rewritten by siteAliases;
// - `/` for visitors without a session is the prerendered landing page, for members the app;
// - a file that exists is served; a missing hashed file under /assets is a 404, never the app;
// - every other path is a page of the app (index.html);
// - the web's security headers (web-headers.json) on everything served here; hashed files cached
//   for a year, the pages, the service worker and the manifest always revalidated.

/** Build files that are never served (the same list as the .htaccess). */
const PRIVATE = /^\/(_headers|_routes\.json|web-headers\.json|prerender\/)/;
const REVALIDATE = new Set([
  '/index.html',
  '/landing.html',
  '/sw.js',
  '/registerSW.js',
  '/manifest.webmanifest',
]);
const IMMUTABLE = 'public, max-age=31536000, immutable';

const hasCookie = (req: Request, name: string) =>
  (req.headers.cookie ?? '').split(';').some((part) => part.trimStart().startsWith(`${name}=`));

export function siteFiles(deps: { dir: string; dist: WebDist; sessionCookie: string }): Router {
  const router = Router();
  // Read once: a deploy replaces the container, so the files never change under a running app.
  let headers: Promise<Record<string, string> | null> | undefined;
  const webHeaders = async () => {
    headers ??= deps.dist.headers();
    const value = await headers;
    if (value === null) headers = undefined; // a later request reads it again
    return value;
  };
  const withHeaders = async (res: Response) => {
    const value = await webHeaders();
    // A build without web-headers.json is a broken release: refuse rather than serve unprotected.
    if (value === null) throw new Error('web files missing in WEB_DIST_DIR');
    for (const [name, header] of Object.entries(value)) res.setHeader(name, header);
  };
  const page = (name: 'index.html' | 'landing.html') => async (req: Request, res: Response) => {
    await withHeaders(res);
    res.setHeader('Cache-Control', 'no-cache');
    res.vary('Cookie');
    res.sendFile(join(deps.dir, name), { dotfiles: 'deny' });
  };
  const files = express.static(deps.dir, {
    index: false,
    redirect: false,
    dotfiles: 'ignore',
    setHeaders(res, path) {
      const url = path.slice(deps.dir.length).replaceAll('\\', '/');
      if (url.startsWith('/assets/')) res.setHeader('Cache-Control', IMMUTABLE);
      else if (REVALIDATE.has(url)) res.setHeader('Cache-Control', 'no-cache');
    },
  });

  router.use(async (req, res, next) => {
    if (req.path === '/api' || req.path.startsWith('/api/')) return next('router');
    if (req.method !== 'GET' && req.method !== 'HEAD') return next('router');
    if (PRIVATE.test(req.path)) {
      await withHeaders(res);
      return res.status(404).type('text/plain').send('Not found');
    }
    if (req.path === '/') {
      const index = hasCookie(req, deps.sessionCookie);
      return page(index ? 'index.html' : 'landing.html')(req, res);
    }
    await withHeaders(res);
    next();
  });
  router.use(files);
  router.use(async (req, res) => {
    if (req.path.startsWith('/assets/')) {
      return res.status(404).type('text/plain').send('Not found');
    }
    return page('index.html')(req, res);
  });
  return router;
}
