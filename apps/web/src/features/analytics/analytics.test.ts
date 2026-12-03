import type { PlausibleConfig } from '@plausible-analytics/tracker';
import { describe, expect, it, vi } from 'vitest';

import { analyticsConfig, createAnalytics } from './analytics';

// PP1.14-S07 (D-600): off without a domain; when on, cleaned requests, and nothing for a
// restricted member.

function fakeTracker() {
  const sent: { name: string; url: string | undefined }[] = [];
  let config: PlausibleConfig | undefined;
  const tracker = {
    init: vi.fn((c: PlausibleConfig) => {
      config = c;
    }),
    track: (name: string, options: { url?: string }) => void sent.push({ name, url: options.url }),
  };
  return { tracker, sent, config: () => config };
}

describe('analyticsConfig', () => {
  it('is off without a domain, on with one', () => {
    expect(analyticsConfig({})).toBeNull();
    expect(analyticsConfig({ VITE_PLAUSIBLE_DOMAIN: '  ' })).toBeNull();
    expect(analyticsConfig({ VITE_PLAUSIBLE_DOMAIN: 'ayoungvest.com' })).toEqual({
      domain: 'ayoungvest.com',
    });
    expect(
      analyticsConfig({
        VITE_PLAUSIBLE_DOMAIN: 'ayoungvest.com',
        VITE_PLAUSIBLE_ENDPOINT: 'https://plausible.io/api/event',
      }),
    ).toEqual({ domain: 'ayoungvest.com', endpoint: 'https://plausible.io/api/event' });
  });
});

describe('createAnalytics', () => {
  it('off: never loads the tracker or asks who the viewer is', async () => {
    const loadTracker = vi.fn();
    const allowed = vi.fn();
    const analytics = createAnalytics(null, { loadTracker, allowed });
    expect(analytics.enabled).toBe(false);
    await analytics.pageview('/');
    await analytics.event('project_published');
    expect(loadTracker).not.toHaveBeenCalled();
    expect(allowed).not.toHaveBeenCalled();
  });

  it('on: initialises once without automatic pageviews, and sends clean URLs', async () => {
    const fake = fakeTracker();
    const analytics = createAnalytics(
      { domain: 'ayoungvest.com' },
      { loadTracker: () => Promise.resolve(fake.tracker), allowed: () => Promise.resolve(true) },
    );
    await analytics.pageview('/projects/:id');
    window.history.pushState({}, '', '/onboarding?step=3');
    await analytics.event('onboarding_completed');
    expect(fake.tracker.init).toHaveBeenCalledTimes(1);
    expect(fake.config()).toMatchObject({
      domain: 'ayoungvest.com',
      autoCapturePageviews: false,
      bindToWindow: false,
    });
    expect(fake.sent).toEqual([
      { name: 'pageview', url: `${window.location.origin}/projects/:id` },
      { name: 'onboarding_completed', url: `${window.location.origin}/onboarding` },
    ]);
  });

  it('cleans every request: path only, outside referrer origin only, no custom properties', () => {
    const fake = fakeTracker();
    const analytics = createAnalytics(
      { domain: 'ayoungvest.com' },
      { loadTracker: () => Promise.resolve(fake.tracker), allowed: () => Promise.resolve(true) },
    );
    return analytics.pageview('/').then(() => {
      const transform = fake.config()!.transformRequest!;
      expect(
        transform({
          n: 'pageview',
          d: 'ayoungvest.com',
          u: 'https://ayoungvest.com/verify-email?token=secret',
          r: 'https://ayoungvest.com/account/delete-confirm?token=secret',
          p: { userId: 'u1' },
        }),
      ).toEqual({
        n: 'pageview',
        d: 'ayoungvest.com',
        u: 'https://ayoungvest.com/verify-email',
        r: null,
      });
    });
  });

  it('sends nothing for a restricted member', async () => {
    const fake = fakeTracker();
    const analytics = createAnalytics(
      { domain: 'ayoungvest.com' },
      { loadTracker: () => Promise.resolve(fake.tracker), allowed: () => Promise.resolve(false) },
    );
    await analytics.pageview('/');
    await analytics.event('project_published');
    expect(fake.tracker.init).not.toHaveBeenCalled();
    expect(fake.sent).toEqual([]);
  });
});
