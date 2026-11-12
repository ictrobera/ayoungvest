// Merging the feed's two sources (PP1.8-S09, NET-06): posts and project updates, each already
// newest first by (createdAt, id), become one list newest first, cut to `limit`. The cursor is the
// last item kept, so the next page continues exactly after it while new items arrive (keyset).

export type Stamped = { createdAt: Date; id: string };

/** Newer first; the same instant is ordered by id, descending (as the database orders them). */
export const newerFirst = (a: Stamped, b: Stamped) =>
  b.createdAt.getTime() - a.createdAt.getTime() || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);

export function mergeNewest<A extends Stamped, B extends Stamped>(
  a: readonly A[],
  b: readonly B[],
  limit: number,
): { items: (A | B)[]; next: Stamped | null } {
  const all = [...a, ...b].sort(newerFirst);
  const items = all.slice(0, limit);
  const last = items.at(-1);
  return {
    items,
    next: all.length > limit && last ? { createdAt: last.createdAt, id: last.id } : null,
  };
}
