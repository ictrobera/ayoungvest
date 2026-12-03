import { describe, expect, it } from 'vitest';

import { queuesOf } from './roles.js';
import { median } from './stats.js';

describe('[ADM-02] moderation metrics helpers (PP1.13-S02c)', () => {
  it('median: the middle value, the mean of the two middle values, or null', () => {
    expect(median([5, 1, 3])).toBe(3);
    expect(median([24, 2, 3, 50])).toBe(13.5);
    expect(median([7])).toBe(7);
    expect(median([])).toBeNull();
  });

  it('queues per role: moderators the moderation queue, curators curation, admins all', () => {
    expect(queuesOf('moderator')).toEqual(['moderation']);
    expect(queuesOf('curator')).toEqual(['curation']);
    expect(queuesOf('admin')).toEqual(['moderation', 'curation', 'admin']);
    expect(queuesOf('member')).toEqual([]);
  });
});
