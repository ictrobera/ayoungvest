import { legalCurrentQuerySchema } from '@ayoungvest/shared';
import { Router } from 'express';
import type { z } from 'zod';

import { validate } from '../../../shared/http/middleware/validate.js';
import type { LegalDocumentRepository } from '../application/ports.js';

// GET /legal/current (PP1.1-S01, LEG-04): public; the current version of each legal document.
export function legalRoutes(documents: Pick<LegalDocumentRepository, 'current'>): Router {
  const router = Router();
  router.get('/legal/current', validate({ query: legalCurrentQuerySchema }), async (req, res) => {
    const { locale } = req.valid.query as z.infer<typeof legalCurrentQuerySchema>;
    res.json({ data: await documents.current(locale) });
  });
  return router;
}
