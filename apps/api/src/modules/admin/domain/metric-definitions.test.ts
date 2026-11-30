import { describe, expect, it } from 'vitest';

import {
  METRICS,
  activatingActions,
  isProvisionalCohort,
  type ActivationCandidate,
} from './metric-definitions.js';

// PP1.13-S01b (ADM-02; D-559, A-2 to A-4): the definitions and the activation rule.
const signup = new Date('2026-12-01T08:00:00Z');
const at = (days: number) => new Date(signup.getTime() + days * 24 * 60 * 60 * 1000);
const member = (over: Partial<ActivationCandidate> = {}): ActivationCandidate => ({
  createdAt: signup,
  emailVerifiedAt: signup,
  onboardingCompletedAt: signup,
  events: [],
  ...over,
});

describe('metric definitions', () => {
  it('cover the eight ADM-02 metrics and the agreed extras, each with a unique key', () => {
    const keys = METRICS.map((m) => m.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const k of [
      'signups',
      'activated_users',
      'wau',
      'mau',
      'projects_published',
      'connections',
      'opportunities_saved',
      'reports_opened',
      'reports_closed',
      'moderation_actions',
      'account_deletions',
      'data_requests_created',
    ]) {
      expect(keys).toContain(k);
    }
  });

  it('only moderation metrics are visible to moderators; sector and country only where agreed', () => {
    expect(METRICS.filter((m) => m.moderatorVisible).map((m) => m.key)).toEqual([
      'reports_opened',
      'reports_closed',
      'moderation_actions',
    ]);
    expect(METRICS.filter((m) => m.dimensions.includes('sector')).map((m) => m.key)).toEqual([
      'signups',
      'activated_users',
      'projects_published',
    ]);
  });
});

describe('activation (D-559)', () => {
  it('counts an activating action within the window', () => {
    const m = member({ events: [{ action: 'post_created', occurredAt: at(13.9) }] });
    expect(activatingActions(m, 14)).toEqual(['post_created']);
  });

  it('an action after the window is kept in the data but does not count', () => {
    const m = member({ events: [{ action: 'post_created', occurredAt: at(14.1) }] });
    expect(activatingActions(m, 14)).toEqual([]);
  });

  it('needs a verified email and finished onboarding', () => {
    const events = [{ action: 'team_joined' as const, occurredAt: at(1) }];
    expect(activatingActions(member({ events, emailVerifiedAt: null }), 14)).toEqual([]);
    expect(activatingActions(member({ events, onboardingCompletedAt: null }), 14)).toEqual([]);
  });

  it('a cohort is provisional until its window has passed (A-3)', () => {
    const tz = 'Africa/Addis_Ababa';
    expect(isProvisionalCohort('2026-12-01', new Date('2026-12-15T12:00:00Z'), tz, 14)).toBe(true);
    expect(isProvisionalCohort('2026-12-01', new Date('2026-12-16T12:00:00Z'), tz, 14)).toBe(false);
  });
});
