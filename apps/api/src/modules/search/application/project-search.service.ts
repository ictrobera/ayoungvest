import {
  normalizeSearchText,
  SEARCH_PAGE_SIZE,
  SEARCH_RESULT_CAP,
  type ProjectResultDto,
  type ProjectSearchQuery,
} from '@ayoungvest/shared';

import { ValidationError } from '../../../shared/application/errors.js';
import type { Actor } from '../../../shared/domain/actor.js';

// Project search and the Marketplace (PP1.9-S06, PRJ-09, PRJ-06; D-b, D-c, D-f, A-5):
// - Visitors find Public summary projects by summary fields and see summary fields only: no
//   owner or team names, no follower counts, no contact details.
// - Members find Public summary and Members projects by summary fields plus problem, solution
//   and target users, never a project whose owner is in a block with them; results add the
//   owner's name and follower count, and a snippet when the keyword matched text the card
//   doesn't show.
// - Archived projects only with "Include archived", marked archived (no join or support actions).
// - Sorts: relevance (default with a keyword; pages, at most 500), newest (default without),
//   most active, most followed (cursor).

export type SortKey = 'relevance' | 'newest' | 'active' | 'followed';
export type ProjectFilters = {
  audience: 'public' | 'members';
  q: string | null;
  types: string[];
  stages: string[];
  sectors: string[];
  supportNeeded: string[];
  skills: string[];
  country: string | null;
  city: string | null;
  includeArchived: boolean;
  excludeOwners: string[];
  countCap: number;
};
type After = { value: number; id: string };
export type ProjectPage =
  | { sort: 'relevance'; limit: number; offset: number }
  | { sort: Exclude<SortKey, 'relevance'>; limit: number; after: After | null };

export interface ProjectSearchStore {
  search(
    filters: ProjectFilters,
    page: ProjectPage,
  ): Promise<{ ids: string[]; total: number; last: After | null }>;
}

/** A result's parts: what everyone may see, what members also get, and text for snippets only. */
export type ProjectCard = {
  summary: Omit<ProjectResultDto, 'owner' | 'followersCount' | 'snippet'>;
  owner: { id: string; displayName: string };
  followersCount: number;
  hidden: { problem: string | null; solution: string | null; targetUsers: string | null };
};
export interface ProjectCards {
  cards(ids: readonly string[]): Promise<ProjectCard[]>;
}

const SNIPPET_FIELDS = ['problem', 'solution', 'targetUsers'] as const;
const SNIPPET_RADIUS = 60;

/** A short piece of the first hidden-from-card field that contains a searched word. */
function snippetOf(card: ProjectCard, words: string[]): ProjectResultDto['snippet'] {
  for (const field of SNIPPET_FIELDS) {
    const original = card.hidden[field];
    if (!original) continue;
    const lower = original.normalize('NFKC').toLowerCase();
    const at = Math.min(...words.map((w) => lower.indexOf(w)).filter((i) => i >= 0));
    if (!Number.isFinite(at)) continue;
    const start = Math.max(0, at - SNIPPET_RADIUS);
    const end = Math.min(original.length, at + SNIPPET_RADIUS);
    const text = `${start > 0 ? '…' : ''}${original.slice(start, end).trim()}${end < original.length ? '…' : ''}`;
    return { field, text };
  }
  return undefined;
}

const encode = (after: After) => Buffer.from(JSON.stringify(after)).toString('base64url');
function decode(cursor: string): After {
  try {
    const value = JSON.parse(Buffer.from(cursor, 'base64url').toString()) as After;
    if (typeof value.value === 'number' && typeof value.id === 'string') return value;
  } catch {
    // fall through
  }
  throw new ValidationError({ 'query.cursor': ['Invalid cursor'] });
}

export class ProjectSearchService {
  constructor(
    private readonly deps: {
      store: ProjectSearchStore;
      cards: ProjectCards;
      blockedIdsFor: (userId: string) => Promise<ReadonlySet<string>>;
      skillKey: (name: string) => string;
    },
  ) {}

  async search(reader: Actor, query: ProjectSearchQuery) {
    const member = reader.userId !== null && reader.status === 'active';
    const q = query.q ? normalizeSearchText(query.q) : '';
    const filters: ProjectFilters = {
      audience: member ? 'members' : 'public',
      q: q || null,
      types: query.types ?? [],
      stages: query.stages ?? [],
      sectors: query.sectors ?? [],
      supportNeeded: query.supportNeeded ?? [],
      skills: (query.skills ?? []).map(this.deps.skillKey),
      country: query.country ?? null,
      city: query.city ? query.city.toLowerCase() : null,
      includeArchived: query.includeArchived === 'true',
      excludeOwners: member ? [...(await this.deps.blockedIdsFor(reader.userId!))] : [],
      countCap: SEARCH_RESULT_CAP + 1,
    };
    const sort: SortKey =
      query.sort && (query.sort !== 'relevance' || q) ? query.sort : q ? 'relevance' : 'newest';
    const page: ProjectPage =
      sort === 'relevance'
        ? { sort, limit: SEARCH_PAGE_SIZE, offset: (query.page - 1) * SEARCH_PAGE_SIZE }
        : { sort, limit: SEARCH_PAGE_SIZE, after: query.cursor ? decode(query.cursor) : null };
    const found = await this.deps.store.search(filters, page);
    const byId = new Map((await this.deps.cards.cards(found.ids)).map((c) => [c.summary.id, c]));
    const words = q.split(' ').filter(Boolean);
    const data: ProjectResultDto[] = found.ids.flatMap((id) => {
      const card = byId.get(id);
      if (!card) return [];
      if (!member) return [card.summary];
      const snippet = words.length > 0 ? snippetOf(card, words) : undefined;
      const { owner, followersCount } = card;
      return [{ ...card.summary, owner, followersCount, ...(snippet ? { snippet } : {}) }];
    });
    const more = sort !== 'relevance' && found.ids.length === SEARCH_PAGE_SIZE && found.last;
    return {
      data,
      total: found.total > SEARCH_RESULT_CAP ? ('500+' as const) : found.total,
      page: sort === 'relevance' ? query.page : null,
      nextCursor: more ? encode(found.last!) : null,
    };
  }
}
