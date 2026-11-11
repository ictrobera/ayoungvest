import type { Actor } from '../../../shared/domain/actor.js';

import type { FollowTargetType } from './network-ports.js';

// Follow targets other modules own (PP1.6-S03, NET-04): a module registers whether a viewer may
// see a target (projects in P1.6, organizations in P2.8). Without a check, the type can't be
// followed yet. Registered at start-up, so the network module never imports them.

export type CanSeeTarget = (viewer: Actor, targetId: string) => Promise<boolean>;
const checks = new Map<FollowTargetType, CanSeeTarget>();

export function registerFollowTarget(type: FollowTargetType, canSee: CanSeeTarget): void {
  checks.set(type, canSee);
}

export const followTargetCheck = (type: FollowTargetType) => checks.get(type);
