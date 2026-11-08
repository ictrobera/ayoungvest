import type { NotificationTargetView } from '@ayoungvest/shared';

// What a notification points to, looked up live (PP1.4-S02, D-d): each feature module registers
// one batched resolver per target type (post, comment, project…) in its phase. `null` means the
// item was removed or the viewer may not see it.

export type ResolvedTarget = Omit<NotificationTargetView, 'type' | 'id'>;
export type TargetResolver = (
  ids: readonly string[],
  viewerId: string,
) => Promise<Map<string, ResolvedTarget | null>>;

const resolvers = new Map<string, TargetResolver>();

export function registerTargetResolver(targetType: string, resolve: TargetResolver): void {
  resolvers.set(targetType, resolve);
}

export const targetResolver = (targetType: string) => resolvers.get(targetType);

/** Tests only. */
export const resetTargetResolvers = () => resolvers.clear();
