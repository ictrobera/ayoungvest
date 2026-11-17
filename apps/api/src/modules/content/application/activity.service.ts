import type { Actor } from '../../../shared/domain/actor.js';
import { NotFoundError } from '../../../shared/domain/errors.js';

import { mergeNewest, type Stamped } from './feed-merge.js';
import type { AuthorRecord, CommentRecord, PostRecord, UpdateRecord } from './ports.js';

// Profile activity and mention suggestions (PP1.8-S10, PRF-05, NET-07, TRS-02; D-355).
// Activity: a member's posts, the updates they wrote on projects the reader may fully see, and
// their comments on posts and updates the reader may see, newest first; members only, on a
// profile the reader may open, never across a block. Mention suggestions: connections first,
// then other active members whose name starts with what was typed; nobody in a block, not
// yourself, at most 8.

type Page = { after: Stamped | null; limit: number };
const SUGGESTIONS = 8;

export interface ActivitySource {
  posts(authorIds: readonly string[], page: Page): Promise<PostRecord[]>;
  updatesBy(authorId: string, page: Page): Promise<UpdateRecord[]>;
  commentsBy(authorId: string, page: Page): Promise<CommentRecord[]>;
  connectionIds(userId: string): Promise<string[]>;
  /** Active members whose name starts with `prefix` (any case), connections listed first. */
  namesStartingWith(
    prefix: string,
    first: readonly string[],
    exclude: readonly string[],
    limit: number,
  ): Promise<AuthorRecord[]>;
}

export type ActivityItem =
  | { kind: 'post'; post: PostRecord; createdAt: Date; id: string }
  | { kind: 'update'; update: UpdateRecord; createdAt: Date; id: string }
  | { kind: 'comment'; comment: CommentRecord; href: string; createdAt: Date; id: string };

export class ActivityService {
  constructor(
    private readonly deps: {
      source: ActivitySource;
      /** Throws when the reader may not open this member's profile (P1.3 rules). */
      profileGuard: (reader: Actor, userId: string) => Promise<void>;
      visibleProjectIds: (reader: Actor, ids: readonly string[]) => Promise<Set<string>>;
      /** Where a comment leads when the reader may see what it is on; else null. */
      commentLink: (reader: Actor, comment: CommentRecord) => Promise<string | null>;
      blockedIdsFor: (userId: string) => Promise<ReadonlySet<string>>;
    },
  ) {}

  async forProfile(reader: Actor, ownerId: string, page: Page) {
    const { source } = this.deps;
    await this.deps.profileGuard(reader, ownerId);
    if ((await this.deps.blockedIdsFor(reader.userId!)).has(ownerId)) {
      throw new NotFoundError('PROFILE_NOT_FOUND');
    }
    const query = { after: page.after, limit: page.limit + 1 };
    const [posts, updates, comments] = await Promise.all([
      source.posts([ownerId], query),
      source.updatesBy(ownerId, query),
      source.commentsBy(ownerId, query),
    ]);
    const merged = mergeNewest<ActivityItem, ActivityItem>(
      [
        ...posts.map((post) => ({
          kind: 'post' as const,
          post,
          createdAt: post.createdAt,
          id: post.id,
        })),
        ...updates.map((update) => ({
          kind: 'update' as const,
          update,
          createdAt: update.createdAt,
          id: update.id,
        })),
      ],
      comments.map((comment) => ({
        kind: 'comment' as const,
        comment,
        href: '',
        createdAt: comment.createdAt,
        id: comment.id,
      })),
      page.limit,
    );
    // Only what the reader may see; the cursor still comes from the merged page.
    const projects = await this.deps.visibleProjectIds(
      reader,
      merged.items.flatMap((i) => (i.kind === 'update' ? [i.update.projectId] : [])),
    );
    const items: ActivityItem[] = [];
    for (const item of merged.items) {
      if (item.kind === 'update' && !projects.has(item.update.projectId)) continue;
      if (item.kind === 'comment') {
        const href = await this.deps.commentLink(reader, item.comment);
        if (!href) continue;
        items.push({ ...item, href });
        continue;
      }
      items.push(item);
    }
    return { items, next: merged.next };
  }

  async mentionSuggestions(reader: Actor, typed: string): Promise<AuthorRecord[]> {
    const prefix = typed.trim();
    if (!prefix) return [];
    const me = reader.userId!;
    const [connections, blocked] = await Promise.all([
      this.deps.source.connectionIds(me),
      this.deps.blockedIdsFor(me),
    ]);
    return this.deps.source.namesStartingWith(prefix, connections, [me, ...blocked], SUGGESTIONS);
  }
}
