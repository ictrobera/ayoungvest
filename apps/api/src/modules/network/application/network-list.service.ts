import type { Actor } from '../../../shared/domain/actor.js';
import type { Clock } from '../../../shared/domain/clock.js';
import { ForbiddenError, NotFoundError, ValidationError } from '../../../shared/domain/errors.js';

import type { CachedBlockQuery } from './block-query.js';
import type { Page } from './connection-ports.js';
import { followTargetCheck } from './follow-targets.js';
import type { FollowRepository, FollowTargetType, Listed, NetworkReader } from './network-ports.js';

// Connections lists, counts, mutual connections and follows (PP1.5-S04, NET-02, NET-04, your
// "lists privacy" decision, A-5–A-7). Blocked people never appear, in either direction. Counts
// leave out only the owner's block relationships, so every viewer sees the same numbers (A-7).

const MUTUALS_SHOWN = 20;

export class NetworkListService {
  constructor(
    private readonly deps: {
      reader: NetworkReader;
      follows: FollowRepository;
      blocks: CachedBlockQuery;
      clock: Clock;
    },
  ) {}

  /** The profiles rule (PRF-06), here because the profiles module depends on this one. */
  async canView(viewer: Actor, ownerId: string): Promise<boolean> {
    if (viewer.userId === ownerId) return true;
    const access = await this.deps.reader.profileAccess(ownerId);
    if (!access?.active) return false;
    if (viewer.userId && (await this.deps.blocks.blockedEither(viewer.userId, ownerId)))
      return false;
    return access.visibility === 'public' || (!!viewer.userId && viewer.status === 'active');
  }

  private async viewable(viewer: Actor, ownerId: string) {
    if (!(await this.canView(viewer, ownerId))) throw new NotFoundError('PROFILE_NOT_FOUND');
  }

  /** Blocks of both people, so neither sees anyone the other is blocked with. */
  private async hidden(...userIds: string[]) {
    const all = await Promise.all(userIds.map((id) => this.deps.blocks.blockedIdsFor(id)));
    return [...new Set(all.flatMap((set) => [...set]))];
  }

  async counts(viewer: Actor, ownerId: string) {
    await this.viewable(viewer, ownerId);
    const exclude = [...(await this.deps.blocks.blockedIdsFor(ownerId))];
    const { reader } = this.deps;
    return {
      connections: await reader.countConnections(ownerId, exclude),
      followers: await reader.countFollowers(ownerId, exclude),
    };
  }

  /** The member and their connections only (A-5). */
  async connections(viewer: Actor, ownerId: string, page: Page): Promise<Listed[]> {
    await this.viewable(viewer, ownerId);
    const me = viewer.userId!;
    if (me !== ownerId && !(await this.deps.reader.areConnected(me, ownerId))) {
      throw new ForbiddenError('CONNECTIONS_LIST_PRIVATE');
    }
    return this.deps.reader.connections(ownerId, await this.hidden(me, ownerId), page);
  }

  async mutuals(viewer: Actor, ownerId: string) {
    await this.viewable(viewer, ownerId);
    const me = viewer.userId!;
    const { reader } = this.deps;
    const hidden = new Set(await this.hidden(me, ownerId));
    const mine = new Set(await reader.connectedIds(me));
    const shared = (await reader.connectedIds(ownerId)).filter(
      (id) => id !== me && mine.has(id) && !hidden.has(id),
    );
    const people = await reader.members(shared.slice(0, MUTUALS_SHOWN));
    return { total: shared.length, members: [...people.values()] };
  }

  async follow(viewer: Actor, targetType: FollowTargetType, targetId: string) {
    const me = viewer.userId!;
    if (targetType !== 'user') {
      // Projects (PP1.6-S03): only ones this member may see; others aren't available yet.
      const canSee = followTargetCheck(targetType);
      if (!canSee) {
        throw new ValidationError({ targetType: ['NOT_AVAILABLE'] }, 'TARGET_TYPE_NOT_AVAILABLE');
      }
      if (!(await canSee(viewer, targetId))) throw new NotFoundError('NOT_FOUND');
      await this.deps.follows.follow(me, targetType, targetId, this.deps.clock.now());
      return;
    }
    if (targetId === me) throw new ValidationError({ targetId: ['SELF'] }, 'CANNOT_FOLLOW_SELF');
    await this.viewable(viewer, targetId);
    await this.deps.follows.follow(me, 'user', targetId, this.deps.clock.now());
  }

  /** Unfollowing a connection's follow means it is never re-created automatically. */
  async unfollow(viewer: Actor, targetType: FollowTargetType, targetId: string) {
    const me = viewer.userId!;
    if ((await this.deps.follows.unfollow(me, targetType, targetId)) === 'connection') {
      await this.deps.follows.optOut(me, targetId);
    }
  }

  /** Silent; for a connection's follow, that side's follow isn't re-created. */
  async removeFollower(userId: string, followerId: string) {
    if ((await this.deps.follows.unfollow(followerId, 'user', userId)) === 'connection') {
      await this.deps.follows.optOut(followerId, userId);
    }
  }

  following(userId: string, page: Page) {
    return this.deps.reader.following(userId, page);
  }

  /** My followers, each with whether I follow them back and are connected (row buttons). */
  async followers(userId: string, page: Page) {
    const { reader } = this.deps;
    const rows = await reader.followers(userId, await this.hidden(userId), page);
    const back = await reader.followedIds(
      userId,
      rows.map((r) => r.id),
    );
    const connected = new Set(await reader.connectedIds(userId));
    return rows.map((r) => ({ ...r, following: back.has(r.id), connected: connected.has(r.id) }));
  }
}
