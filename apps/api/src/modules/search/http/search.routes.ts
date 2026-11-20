import {
  peopleSearchQuerySchema,
  projectSearchQuerySchema,
  type PeopleSearchQuery,
  type PersonResultDto,
  type ProjectSearchPageDto,
  type ProjectSearchQuery,
  type SearchPageDto,
} from '@ayoungvest/shared';
import { Router, type RequestHandler } from 'express';

import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { ok } from '../../../shared/http/respond.js';
import type { PeopleSearchService } from '../application/people-search.service.js';
import type { ProjectSearchService } from '../application/project-search.service.js';

// Search routes (PP1.9), behind the tiered search limit (S02), never indexed:
// - GET /search/people (S03): members only; visitors get 401 and the web shows a sign-in
//   prompt (D-b).
// - GET /search/projects (S06): members and visitors (the public Marketplace); what each gets
//   is decided by the service.

export function searchRoutes(deps: {
  people: PeopleSearchService;
  projects: ProjectSearchService;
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
  router.get(
    '/search/projects',
    deps.limit,
    validate({ query: projectSearchQuerySchema }),
    async (req, res) => {
      res.setHeader('X-Robots-Tag', 'noindex');
      const body: ProjectSearchPageDto = await deps.projects.search(
        req.actor,
        req.valid.query as ProjectSearchQuery,
      );
      ok(res, body);
    },
  );
  return router;
}
