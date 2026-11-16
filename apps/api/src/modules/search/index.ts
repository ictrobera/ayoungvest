import type { Router } from 'express';

import type { Container } from '../../container.js';
import type { PrismaClient } from '../../shared/infrastructure/prisma.js';

import { SearchIndexer } from './application/search-indexer.js';
import { englishLabels } from './infrastructure/english-labels.js';
import { PrismaSearchSources } from './infrastructure/prisma-search-sources.js';
import { searchDocumentsPg } from './infrastructure/search-documents.pg.js';

// Search module (PP1.9): the index of profiles and projects (S01), kept in step by events and
// limited by tiers (S02), queried by people search (S03) and project search (S04). Other modules
// use only what is exported here.

export type { EntityType } from './application/search-indexer.js';

/** The indexer; needs only the database and a clock (also used by the reindex command). */
export function searchIndexer(deps: { prisma: PrismaClient; clock: { now(): Date } }) {
  return new SearchIndexer({
    sources: new PrismaSearchSources(deps.prisma),
    store: searchDocumentsPg(deps.prisma),
    labels: englishLabels,
    clock: deps.clock,
  });
}

export function register(_container: Container, _router: Router): void {
  // Routes and event handlers arrive with S02–S04.
}
