import type { MemberSummary, Page } from './connection-ports.js';

// Lists, counts and follows (PP1.5-S04).

export type FollowTargetType = 'user' | 'project' | 'organization';
/** A person in a list; `at` and `cursorId` are the list row's time and id (the page cursor). */
export type Listed = MemberSummary & { at: Date; cursorId: string };
export type ProfileAccess = { active: boolean; visibility: 'public' | 'members' };

export interface NetworkReader {
  /** The owner's profile, for the "can this viewer see it" rule (null: no such profile). */
  profileAccess(userId: string): Promise<ProfileAccess | null>;
  areConnected(a: string, b: string): Promise<boolean>;
  connectedIds(userId: string): Promise<string[]>;
  /** Connections of `ownerId`, newest connection first, without `exclude`. */
  connections(ownerId: string, exclude: readonly string[], page: Page): Promise<Listed[]>;
  countConnections(ownerId: string, exclude: readonly string[]): Promise<number>;
  countFollowers(
    targetId: string,
    exclude: readonly string[],
    targetType?: FollowTargetType,
  ): Promise<number>;
  /** People following the user, newest first, without `exclude`. */
  followers(
    targetId: string,
    exclude: readonly string[],
    page: Page,
    targetType?: FollowTargetType,
  ): Promise<Listed[]>;
  /** People the user follows, newest first. */
  following(userId: string, page: Page): Promise<Listed[]>;
  members(ids: readonly string[]): Promise<Map<string, MemberSummary>>;
  followedIds(followerId: string, ids: readonly string[]): Promise<Set<string>>;
}

export interface FollowRepository {
  /** Idempotent; an existing follow keeps its source. */
  follow(
    followerId: string,
    targetType: FollowTargetType,
    targetId: string,
    at: Date,
  ): Promise<void>;
  /** The removed follow's source, or null when there was none. */
  unfollow(
    followerId: string,
    targetType: FollowTargetType,
    targetId: string,
  ): Promise<'manual' | 'connection' | null>;
  /** Never re-create this side's connection follow automatically (your decision). */
  optOut(followerId: string, targetId: string): Promise<void>;
}
