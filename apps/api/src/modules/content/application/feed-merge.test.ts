import { describe, expect, it } from 'vitest';

import { mergeNewest, newerFirst, type Stamped } from './feed-merge.js';

// PP1.8-S09 (NET-06): the feed merge, including a randomized check against a plain sort.

const at = (seconds: number, id: string): Stamped => ({ createdAt: new Date(seconds * 1000), id });

describe('mergeNewest', () => {
  it('interleaves newest first, ties by id, and gives the cursor only when more remain', () => {
    const posts = [at(5, 'p2'), at(3, 'p1')];
    const updates = [at(5, 'u1'), at(4, 'u0')];
    const { items, next } = mergeNewest(posts, updates, 3);
    expect(items.map((i) => i.id)).toEqual(['u1', 'p2', 'u0']);
    expect(next).toEqual(at(4, 'u0'));
    expect(mergeNewest(posts, updates, 4).next).toBeNull();
  });

  it('matches sorting everything, for random inputs, and pages never repeat or skip', () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let run = 0; run < 50; run++) {
      const make = (prefix: string) =>
        Array.from({ length: Math.floor(random() * 15) }, (_, i) =>
          at(Math.floor(random() * 10), `${prefix}${i}`),
        ).sort(newerFirst);
      const a = make('a');
      const b = make('b');
      const expected = [...a, ...b].sort(newerFirst).map((x) => x.id);
      // Page through with the cursor, the way the database query does.
      const seen: string[] = [];
      let cursor: Stamped | null = null;
      for (;;) {
        const after = (x: Stamped) => !cursor || newerFirst(cursor, x) < 0; // strictly older
        const page = mergeNewest(a.filter(after), b.filter(after), 4);
        seen.push(...page.items.map((x) => x.id));
        if (!page.next) break;
        cursor = page.next;
      }
      expect(seen).toEqual(expected);
    }
  });
});
