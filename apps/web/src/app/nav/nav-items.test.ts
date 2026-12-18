import { describe, expect, it } from 'vitest';

import common from '../../../../../packages/shared/locales/en/common.json';
import legal from '../../../../../packages/shared/locales/en/legal.json';

import {
  MAX_BOTTOM_TABS,
  NAV_ITEMS,
  visibleNavItems,
  type NavItem,
  type Release,
} from './nav-items';

const ids = (items: NavItem[]) => items.map((item) => item.id);
const RELEASES: Release[] = ['R1', 'R2', 'R3'];
const LATER = ['messages', 'mentors', 'lab', 'challenges', 'mentor'];

describe('nav items (PM0.3-S05, UI-01/UI-02)', () => {
  it('shows the R1 items per placement in UI-01 order', () => {
    expect(ids(visibleNavItems('side', 'R1'))).toEqual([
      'home',
      'network',
      'marketplace',
      'opportunities',
      'notifications',
      'profile',
    ]);
    expect(ids(visibleNavItems('bottom', 'R1'))).toEqual([
      'home',
      'network',
      'marketplace',
      'opportunities',
    ]);
    expect(ids(visibleNavItems('top', 'R1'))).toEqual(['notifications']);
    expect(ids(visibleNavItems('more', 'R1'))).toEqual(['profile', 'settings']);
  });

  it('hides Messages, Mentors, Lab, Challenges and Mentor in R1 everywhere', () => {
    const placements = ['side', 'bottom', 'top', 'more', 'publicHeader', 'footer'] as const;
    const shown = placements.flatMap((p) => ids(visibleNavItems(p, 'R1')));
    for (const id of LATER) expect(shown).not.toContain(id);
  });

  it('shows later items once their release is current', () => {
    expect(ids(visibleNavItems('side', 'R2'))).toEqual(
      expect.arrayContaining(['messages', 'mentors']),
    );
    expect(ids(visibleNavItems('side', 'R2'))).not.toContain('lab');
    expect(ids(visibleNavItems('more', 'R3'))).toEqual(expect.arrayContaining(LATER));
  });

  it('shows only Sign in in the visitor header (D-680)', () => {
    for (const release of RELEASES) {
      expect(ids(visibleNavItems('publicHeader', release))).toEqual(['signIn']);
    }
  });

  it('keeps sign up, Start building and the legal links declared but disabled (D-197)', () => {
    for (const id of [
      'signUp',
      'startBuilding',
      'legal-terms',
      'legal-privacy',
      'legal-conduct',
      'legal-ip',
    ]) {
      expect(NAV_ITEMS.find((item) => item.id === id)?.disabled).toBeTruthy();
    }
    for (const release of RELEASES) {
      expect(visibleNavItems('landing', release)).toEqual([]);
      expect(visibleNavItems('footer', release)).toEqual([]);
    }
  });

  it('never needs more than 5 bottom tabs (bottom items + More) in any release', () => {
    for (const release of RELEASES) {
      expect(visibleNavItems('bottom', release).length + 1).toBeLessThanOrEqual(MAX_BOTTOM_TABS);
    }
  });

  it('every label key exists in the English strings', () => {
    const namespaces: Record<string, unknown> = { common, legal };
    const missing = NAV_ITEMS.filter(({ labelKey }) => {
      const [ns, path] = labelKey.split(':') as [string, string];
      const value = path
        .split('.')
        .reduce<unknown>(
          (node, part) => (node as Record<string, unknown> | undefined)?.[part],
          namespaces[ns],
        );
      return typeof value !== 'string';
    });
    expect(missing.map((entry) => entry.labelKey)).toEqual([]);
  });

  it('has unique ids', () => {
    expect(new Set(ids([...NAV_ITEMS])).size).toBe(NAV_ITEMS.length);
  });
});
