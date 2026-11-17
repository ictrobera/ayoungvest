import type { Actor } from '../../../shared/domain/actor.js';

import { mergeNewest, type Stamped } from './feed-merge.js';
import type { PostRecord, UpdateRecord } from './ports.js';

// The home feed (PP1.8-S09, NET-05, NET-06, PRJ-08, TRS-02; D-339, D-353, D-356): newest first,
// the member's own posts and those of people they follow, and updates from projects they follow
// or are on, when they may see the full project. Built fresh on each request (no cache, D-356).
// Anything by someone in a block with the reader is left out, except a teammate's update on the
// reader's own project, which comes folded (D-353).

type Page = { after: Stamped | null; limit: number };

export interface FeedSource {
  followedUserIds(userId: string): Promise<string[]>;
  /** Projects the member follows or is on, and the ones they are on. */
  projectIds(userId: string): Promise<{ all: string[]; team: Set<string> }>;
  posts(authorIds: readonly string[], page: Page): Promise<PostRecord[]>;
  updates(projectIds: readonly string[], page: Page): Promise<UpdateRecord[]>;
}

export type FeedItem =
  | { kind: 'post'; post: PostRecord; createdAt: Date; id: string }
  | { kind: 'update'; update: UpdateRecord & { collapsed: boolean }; createdAt: Date; id: string };

export class FeedService {
  constructor(
    private readonly deps: {
      source: FeedSource;
      visibleProjectIds: (reader: Actor, ids: readonly string[]) => Promise<Set<string>>;
      blockedIdsFor: (userId: string) => Promise<ReadonlySet<string>>;
    },
  ) {}

  async forUser(reader: Actor, page: Page): Promise<{ items: FeedItem[]; next: Stamped | null }> {
    const { source } = this.deps;
    const me = reader.userId!;
    const [followed, projects, blocked] = await Promise.all([
      source.followedUserIds(me),
      source.projectIds(me),
      this.deps.blockedIdsFor(me),
    ]);
    const visible = [...(await this.deps.visibleProjectIds(reader, projects.all))];
    const query = { after: page.after, limit: page.limit + 1 };
    const [posts, updates] = await Promise.all([
      source.posts([...new Set([me, ...followed])], query),
      source.updates(visible, query),
    ]);
    const merged = mergeNewest(
      posts.map((post) => ({
        kind: 'post' as const,
        post,
        createdAt: post.createdAt,
        id: post.id,
      })),
      updates.map((update) => ({
        kind: 'update' as const,
        update,
        createdAt: update.createdAt,
        id: update.id,
      })),
      page.limit,
    );
    // Read-time block check: dropping an item never moves the cursor, so pages stay stable.
    const items = merged.items.flatMap((item): FeedItem[] => {
      if (item.kind === 'post') return blocked.has(item.post.authorId) ? [] : [item];
      const inBlock = blocked.has(item.update.authorId);
      const teammates = projects.team.has(item.update.projectId) && item.update.authorRole !== null;
      if (inBlock && !teammates) return [];
      return [{ ...item, update: { ...item.update, collapsed: inBlock } }];
    });
    return { items, next: merged.next };
  }
}
