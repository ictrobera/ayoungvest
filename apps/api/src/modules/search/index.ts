import { createHmac } from 'node:crypto';

import type { Router } from 'express';

import type { Container } from '../../container.js';
import { newId } from '../../shared/domain/ids.js';
import type { OutboxHandlerRegistry } from '../../shared/infrastructure/outbox.js';
import { databaseOf, type PrismaClient } from '../../shared/infrastructure/prisma.js';
import { searchBlocks } from '../moderation/index.js';
import { blockQuery, connectionQuery } from '../network/index.js';
import { normalizeSkillName } from '../profiles/index.js';

import { PeopleSearchService } from './application/people-search.service.js';
import { ProjectSearchService } from './application/project-search.service.js';
import { SearchAbuseLog } from './application/search-abuse.js';
import { SearchIndexer, type EntityType } from './application/search-indexer.js';
import { adminSearchAbuseRoutes } from './http/admin-search-abuse.routes.js';
import { searchRateLimit } from './http/search-rate-limit.js';
import { searchRoutes } from './http/search.routes.js';
import { englishLabels } from './infrastructure/english-labels.js';
import { peopleSearchMysql } from './infrastructure/people-search.mysql.js';
import { peopleSearchPg } from './infrastructure/people-search.pg.js';
import { PrismaPersonCards } from './infrastructure/prisma-person-cards.js';
import { PrismaProjectCards } from './infrastructure/prisma-project-cards.js';
import { PrismaSearchAbuseRepository } from './infrastructure/prisma-search-abuse.repository.js';
import { PrismaSearchSources } from './infrastructure/prisma-search-sources.js';
import { projectSearchMysql } from './infrastructure/project-search.mysql.js';
import { projectSearchPg } from './infrastructure/project-search.pg.js';
import { searchDocumentsMysql } from './infrastructure/search-documents.mysql.js';
import { searchDocumentsPg } from './infrastructure/search-documents.pg.js';

// Search module (PP1.9): the index of profiles and projects (S01), kept in step by events, with
// tiered limits and the abuse log (S02), queried by people search (S03) and project search (S04).
// Other modules use only what is exported here.

export type { EntityType } from './application/search-indexer.js';
export type { SearchDocument } from './application/documents.js';
export { englishLabels } from './infrastructure/english-labels.js';
/** MySQL keyword matching, for the Hub's MySQL search (PP1.14-Y3). */
export { inList, keywordSql } from './infrastructure/keyword.mysql.js';
export { typoSqlPg } from './infrastructure/keyword.pg.js';

// Each raw-SQL adapter in the form for the client's database (PP1.14-Y3, D-656).
const onMysql = (prisma: PrismaClient) => databaseOf(prisma) === 'mysql';
const searchDocuments = (prisma: PrismaClient) =>
  onMysql(prisma) ? searchDocumentsMysql(prisma) : searchDocumentsPg(prisma);

/** The indexer; needs only the database and a clock (also used by the reindex command). */
export function searchIndexer(deps: { prisma: PrismaClient; clock: { now(): Date } }) {
  return new SearchIndexer({
    sources: new PrismaSearchSources(deps.prisma),
    store: searchDocuments(deps.prisma),
    labels: englishLabels,
    clock: deps.clock,
  });
}

/** The index store, for the 5-minute sort-key refresh job. */
export const searchStore = (container: Container) => searchDocuments(container.prisma);

export function searchAbuseLog(container: Container): SearchAbuseLog {
  return new SearchAbuseLog({
    repository: new PrismaSearchAbuseRepository(container.prisma),
    clock: container.clock,
    newId,
    retentionDays: container.config.SEARCH_ABUSE_RETENTION_DAYS,
  });
}

/** The tiered limit for search routes (S03, S04): `router.get('/search/…', searchLimit(c), …)`. */
export function searchLimit(container: Container) {
  const abuse = searchAbuseLog(container);
  const blocks = searchBlocks(container);
  return searchRateLimit({
    limit: (tier) => container.rateLimit(tier),
    accountCreatedAt: async (userId) =>
      (
        await container.prisma.user.findUnique({
          where: { id: userId },
          select: { createdAt: true },
        })
      )?.createdAt ?? null,
    newAccountDays: container.config.SEARCH_NEW_ACCOUNT_DAYS,
    now: () => container.clock.now(),
    // A search-specific HMAC of the IP with the rate-limit secret: no raw IP, no new secret.
    hashIp: (ip) =>
      createHmac('sha256', container.config.RATE_LIMIT_PEPPER)
        .update(`search-abuse:${ip}`)
        .digest('hex')
        .slice(0, 32),
    recordAbuse: (subject, tier) => abuse.record(subject, tier),
    isBlocked: (userId, ipHash) => blocks.isBlocked(userId, ipHash),
    onLogError: (error) => container.logger.error({ err: error }, 'search abuse not recorded'),
  });
}

/** People search (PP1.9-S03): members find members by keyword and filters. */
export function peopleSearchService(container: Container): PeopleSearchService {
  const blocks = blockQuery(container);
  const connections = connectionQuery(container);
  return new PeopleSearchService({
    store: (onMysql(container.prisma) ? peopleSearchMysql : peopleSearchPg)(container.prisma),
    cards: new PrismaPersonCards(container.prisma),
    blockedIdsFor: (userId) => blocks.blockedIdsFor(userId),
    skillKey: normalizeSkillName,
    codesOf: async (userId) =>
      (
        await container.prisma.profileTag.findMany({
          where: { profileId: userId, kind: { in: ['sector', 'interest'] } },
          select: { code: true },
        })
      ).map((t) => t.code),
    connectedIds: (userId) => connections.connectedIds(userId),
    clock: container.clock,
  });
}

/** Project search and the Marketplace (PP1.9-S06): members and visitors. */
export function projectSearchService(container: Container): ProjectSearchService {
  const blocks = blockQuery(container);
  return new ProjectSearchService({
    store: (onMysql(container.prisma) ? projectSearchMysql : projectSearchPg)(container.prisma),
    cards: new PrismaProjectCards(container.prisma),
    blockedIdsFor: (userId) => blocks.blockedIdsFor(userId),
    skillKey: normalizeSkillName,
  });
}

/** Events that change what a profile or project may be found by (PP1.9-S02). */
const PROFILE_EVENTS = [
  'ProfileUpdated',
  'ProfileVisibilityChanged',
  'EmailVerified',
  'PasswordChanged', // a password reset also confirms the email
] as const;
const PROJECT_EVENTS = [
  'ProjectPublished',
  'ProjectUpdated',
  'ProjectUnpublished',
  'ProjectVisibilityChanged',
  'ProjectArchived',
  'ProjectUnarchived',
  'ProjectDeleted',
  'ProjectRestored',
] as const;

export function registerOutboxHandlers(registry: OutboxHandlerRegistry, container: Container) {
  const indexer = searchIndexer(container);
  const index = (type: EntityType, id: string) => indexer.index(type, id).then(() => undefined);
  for (const type of PROFILE_EVENTS) {
    registry.on(type, (event) => index('profile', event.payload.userId));
  }
  for (const type of PROJECT_EVENTS) {
    registry.on(type, (event) => index('project', event.payload.projectId));
  }
}

export function register(container: Container, router: Router): void {
  router.use(adminSearchAbuseRoutes(searchAbuseLog(container)));
  router.use(
    searchRoutes({
      people: peopleSearchService(container),
      projects: projectSearchService(container),
      limit: searchLimit(container),
      publicUrl: (key) => container.storage.publicUrl(key),
    }),
  );
}
