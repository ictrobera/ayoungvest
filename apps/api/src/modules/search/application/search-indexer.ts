import {
  profileDocument,
  projectDocument,
  type Labels,
  type ProfileFacts,
  type ProjectFacts,
  type SearchDocument,
} from './documents.js';

// Keeps the search index in step with profiles and projects (PP1.9-S01). Indexing one entity
// reads it fresh and either writes its document or deletes it when it is no longer searchable,
// so repeating it is harmless (events, jobs and the reindex command may overlap). The reindex
// walks every profile or project in id order, in batches, and can resume after a given id.

export type EntityType = SearchDocument['entityType'];

export interface SearchStore {
  upsert(doc: SearchDocument, at: Date): Promise<void>;
  remove(entityType: EntityType, entityId: string): Promise<void>;
}

/** Project sort keys that change often (followers, activity), refreshed every 5 minutes (A-3). */
export interface SortKeyRefresh {
  /** Returns how many documents changed. */
  refreshSortKeys(): Promise<number>;
}

export interface SearchSources {
  /** Null when there is no such profile (e.g. the account is gone). */
  profile(userId: string): Promise<ProfileFacts | null>;
  project(projectId: string): Promise<ProjectFacts | null>;
  /** Ids in ascending order after `after` (null: from the start). */
  ids(entityType: EntityType, after: string | null, limit: number): Promise<string[]>;
}

export class SearchIndexer {
  constructor(
    private readonly deps: {
      sources: SearchSources;
      store: SearchStore;
      labels: Labels;
      clock: { now(): Date };
    },
  ) {}

  /** Writes or deletes one entity's document. Returns whether it is searchable now. */
  async index(entityType: EntityType, entityId: string): Promise<boolean> {
    // Opportunities are indexed by their own module (PP1.10-S04a), with this store.
    if (entityType === 'opportunity') throw new Error('index opportunities in their module');
    const { sources, store, labels, clock } = this.deps;
    const doc =
      entityType === 'profile'
        ? await sources.profile(entityId).then((p) => p && profileDocument(p, labels))
        : await sources.project(entityId).then((p) => p && projectDocument(p, labels));
    if (!doc) {
      await store.remove(entityType, entityId);
      return false;
    }
    await store.upsert(doc, clock.now());
    return true;
  }

  /** Every entity of a type, `batch` at a time; `onBatch` gets the last id done (for resuming). */
  async reindex(
    entityType: EntityType,
    options: {
      after?: string | null;
      batch?: number;
      onBatch?: (lastId: string, done: number) => void;
    } = {},
  ): Promise<number> {
    const batch = options.batch ?? 200;
    let after = options.after ?? null;
    let done = 0;
    for (;;) {
      const ids = await this.deps.sources.ids(entityType, after, batch);
      for (const id of ids) await this.index(entityType, id);
      done += ids.length;
      if (ids.length === 0) return done;
      after = ids.at(-1)!;
      options.onBatch?.(after, done);
      if (ids.length < batch) return done;
    }
  }
}
