import {
  peopleSearchQuerySchema,
  type PeopleSearchQuery,
  type PersonResultDto,
  type SearchPageDto,
} from '@ayoungvest/shared';
import { Router, type RequestHandler } from 'express';

import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { ok } from '../../../shared/http/respond.js';
import type { PeopleSearchService } from '../application/people-search.service.js';

// GET /search/people (PP1.9-S03, NET-09): members only (visitors get 401 and the web shows a
// sign-in prompt, D-b), behind the tiered search limit, never indexed.

export function searchRoutes(deps: {
  people: PeopleSearchService;
  limit: RequestHandler;
  publicUrl: (key: string) => string;
}): Router {
  const router = Router();
  router.get(
    '/search/people',
    requireAuth,
    deps.limit,
    validate({ query: peopleSearchQuerySchema }),
    async (req, res) => {
      res.setHeader('X-Robots-Tag', 'noindex');
      const result = await deps.people.search(req.actor, req.valid.query as PeopleSearchQuery);
      const body: SearchPageDto<PersonResultDto> = {
        ...result,
        data: result.data.map(({ avatarKey, ...person }) => ({
          ...person,
          avatarUrl: avatarKey ? deps.publicUrl(avatarKey) : null,
        })),
      };
      ok(res, body);
    },
  );
  return router;
}
