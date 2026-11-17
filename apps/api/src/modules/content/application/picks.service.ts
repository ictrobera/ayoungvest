import type { Actor } from '../../../shared/domain/actor.js';

import type { AuthorRecord } from './ports.js';

// Picks for a new member's empty feed (PP1.8-S11, NET-06; D-355). Hidden once the member follows
// 5 or more people or projects. Otherwise: up to 5 members and 5 projects that share a sector or
// interest with them (members by recent activity; projects published at Public summary or Members
// level, by recent activity), filled with "Active on AyoungVest" ones when there are too few.
// Never the member themself, their own projects, anything they already follow, or anyone in a
// block with them. Opportunities come from P1.10 (none until then). Built fresh each time, so a
// pick disappears as soon as it is followed. Featured projects (S12) come first in their own list,
// labelled "Featured by the AyoungVest team", and are not repeated among the other projects.

const HIDE_AT = 5;
const EACH = 5;

export type ProjectPick = { id: string; title: string; summary: string; ownerId: string };

export interface PicksSource {
  followedIds(userId: string): Promise<{ users: string[]; projects: string[] }>;
  /** The member's sector and interest codes (interests use the sector codes). */
  codes(userId: string): Promise<string[]>;
  ownProjectIds(userId: string): Promise<string[]>;
  /** Active, verified members; sharing a code when `codes` is given. Most recently active first. */
  members(
    codes: readonly string[] | null,
    exclude: readonly string[],
    limit: number,
  ): Promise<AuthorRecord[]>;
  /** Published Public summary and Members projects; sharing a sector when `codes` is given. */
  projects(
    codes: readonly string[] | null,
    exclude: readonly string[],
    limit: number,
  ): Promise<ProjectPick[]>;
  /** Pinned projects that still qualify, newest pin first. */
  featuredPicks(): Promise<ProjectPick[]>;
}

/** Opportunity suggestions (P1.10 implements it). */
export interface OpportunityPicksQuery {
  forUser(userId: string): Promise<{ id: string; title: string }[]>;
}
export const noOpportunityPicks: OpportunityPicksQuery = { forUser: async () => [] };

type Picked<T> = T & { fallback: boolean };

export class PicksService {
  constructor(
    private readonly deps: {
      source: PicksSource;
      visibleProjectIds: (reader: Actor, ids: readonly string[]) => Promise<Set<string>>;
      blockedIdsFor: (userId: string) => Promise<ReadonlySet<string>>;
      opportunities: OpportunityPicksQuery;
    },
  ) {}

  /** Matching picks first, then fallback ones, never the same twice, up to `EACH`. */
  private async fill<T extends { id: string }>(
    find: (
      codes: readonly string[] | null,
      exclude: readonly string[],
      limit: number,
    ) => Promise<T[]>,
    codes: readonly string[],
    exclude: readonly string[],
    keep: (rows: T[]) => Promise<T[]>,
  ): Promise<Picked<T>[]> {
    const matched = codes.length ? await keep(await find(codes, exclude, EACH * 2)) : [];
    const picks: Picked<T>[] = matched.slice(0, EACH).map((p) => ({ ...p, fallback: false }));
    if (picks.length < EACH) {
      const more = await keep(await find(null, [...exclude, ...picks.map((p) => p.id)], EACH * 2));
      picks.push(...more.slice(0, EACH - picks.length).map((p) => ({ ...p, fallback: true })));
    }
    return picks;
  }

  async forUser(reader: Actor) {
    const { source } = this.deps;
    const me = reader.userId!;
    const followed = await source.followedIds(me);
    if (followed.users.length + followed.projects.length >= HIDE_AT) {
      return { hide: true, members: [], featured: [], projects: [], opportunities: [] };
    }
    const [codes, own, blocked] = await Promise.all([
      source.codes(me),
      source.ownProjectIds(me),
      this.deps.blockedIdsFor(me),
    ]);
    const notBlocked = [...blocked];
    const members = await this.fill(
      (c, ex, n) => source.members(c, ex, n),
      codes,
      [me, ...followed.users, ...notBlocked],
      async (rows) => rows,
    );
    const keep = async (rows: ProjectPick[]) => {
      const visible = await this.deps.visibleProjectIds(
        reader,
        rows.map((p) => p.id),
      );
      return rows.filter((p) => visible.has(p.id) && !blocked.has(p.ownerId));
    };
    const skip = new Set([...followed.projects, ...own]);
    const featured = await keep((await source.featuredPicks()).filter((p) => !skip.has(p.id)));
    const projects = await this.fill(
      (c, ex, n) => source.projects(c, ex, n),
      codes,
      [...skip, ...featured.map((p) => p.id)],
      keep,
    );
    return {
      hide: false,
      members,
      featured,
      projects,
      opportunities: await this.deps.opportunities.forUser(me),
    };
  }
}
