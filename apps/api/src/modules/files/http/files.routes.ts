import { pipeline } from 'node:stream/promises';

import { Router, type Response } from 'express';

import { ForbiddenError, NotFoundError } from '../../../shared/application/errors.js';
import type { BucketKind, LocalFile, LocalFiles } from '../../../shared/application/ports.js';

// Files kept on the server's disk (PP1.14-Y1, D-646). `GET /files/public/:prefix/:name`
// serves a public file (avatars, cover images) to anyone; `GET /files/private/:prefix/:name` only
// with a valid, unexpired signature from DiskStorage.getSignedUrl (403 otherwise, as S3 answers).
// Neither reads the session or the database, so an image costs no database connection; no rate
// limit for the same reason (the bytes are public, or behind a link that expires). With S3 storage
// both answer 404.

const one = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

async function send(res: Response, file: LocalFile): Promise<void> {
  res.status(200);
  res.setHeader('Content-Type', file.contentType);
  res.setHeader('Content-Length', String(file.size));
  res.setHeader('Cache-Control', file.cacheControl);
  // The web shows these from its own origin (Cloudflare Pages until the move): allow it to embed
  // them. The API's CSP (default-src 'none') and nosniff still apply to every file.
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  try {
    await pipeline(file.stream, res);
  } catch (error) {
    // The visitor left before the end (a closed tab): nothing to report.
    if ((error as NodeJS.ErrnoException).code !== 'ERR_STREAM_PREMATURE_CLOSE') throw error;
  }
}

export function filesRoutes(localFiles: LocalFiles | null): Router {
  const router = Router();
  const serve = (bucket: BucketKind) =>
    async function serveFile(
      req: { params: Record<string, string>; query: Record<string, unknown> },
      res: Response,
    ): Promise<void> {
      if (!localFiles) throw new NotFoundError();
      const key = `${req.params.prefix}/${req.params.name}`;
      if (bucket === 'private') {
        const exp = one(req.query.exp);
        const sig = one(req.query.sig);
        const dl = one(req.query.dl);
        if (!exp || !sig || !localFiles.verify({ key, exp, sig, ...(dl ? { dl } : {}) })) {
          throw new ForbiddenError();
        }
        if (dl) res.setHeader('Content-Disposition', dl);
      }
      const file = await localFiles.open(bucket, key);
      if (!file) throw new NotFoundError();
      await send(res, file);
    };
  router.get('/files/public/:prefix/:name', serve('public'));
  router.get('/files/private/:prefix/:name', serve('private'));
  return router;
}
