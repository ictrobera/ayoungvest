import type {
  PlausibleConfig,
  PlausibleEventOptions,
  PlausibleRequestPayload,
} from '@plausible-analytics/tracker';

import { cleanPath, cleanReferrer, cleanUrl } from './paths';

import { fetchSession } from '@/features/auth/useSession';
import { getPrivacySettings } from '@/features/privacy/api';
import { keys } from '@/shared/api/keys';
import { queryClient } from '@/shared/api/query-client';

// Cookieless Plausible analytics (PP1.14-S07, SI-09, USE-01 timing, D-600). Off unless the build
// sets VITE_PLAUSIBLE_DOMAIN; while off, nothing is loaded or sent. When on, the npm tracker loads in its
// own chunk (no third-party script), every request is cleaned (paths only, IDs as `:id`, an
// outside referrer's origin only), and nothing at all is sent for a member whose processing is
// restricted (GET /me/privacy, P1.12).

export type FunnelEvent = 'signup_completed' | 'onboarding_completed' | 'project_published';

export type AnalyticsConfig = { domain: string; endpoint?: string };

type Tracker = {
  init: (config: PlausibleConfig) => void;
  track: (name: string, options: PlausibleEventOptions) => void;
};

export function analyticsConfig(
  env: Record<string, unknown> = import.meta.env,
): AnalyticsConfig | null {
  const domain =
    typeof env.VITE_PLAUSIBLE_DOMAIN === 'string' ? env.VITE_PLAUSIBLE_DOMAIN.trim() : '';
  if (!domain) return null;
  const endpoint =
    typeof env.VITE_PLAUSIBLE_ENDPOINT === 'string' && env.VITE_PLAUSIBLE_ENDPOINT.trim()
      ? env.VITE_PLAUSIBLE_ENDPOINT.trim()
      : undefined;
  return { domain, ...(endpoint ? { endpoint } : {}) };
}

/** Visitors are counted; a member only while their processing isn't restricted. */
export async function analyticsAllowed(): Promise<boolean> {
  try {
    const session = await queryClient.fetchQuery({
      queryKey: keys.session(),
      queryFn: fetchSession,
      staleTime: Infinity,
    });
    if (!session.user) return true;
    const settings = await queryClient.fetchQuery({
      queryKey: keys.privacy.settings(),
      queryFn: getPrivacySettings,
      staleTime: 5 * 60_000,
    });
    return !settings.processingRestricted;
  } catch {
    return false; // unknown: send nothing
  }
}

export function createAnalytics(
  config: AnalyticsConfig | null,
  deps: {
    loadTracker: () => Promise<Tracker>;
    allowed: () => Promise<boolean>;
  },
) {
  let tracker: Promise<Tracker> | null = null;
  const ready = () => {
    tracker ??= deps.loadTracker().then((t) => {
      t.init({
        domain: config!.domain,
        ...(config!.endpoint ? { endpoint: config!.endpoint } : {}),
        autoCapturePageviews: false,
        bindToWindow: false,
        logging: false,
        // Custom properties are never sent (`p` is dropped).
        transformRequest: ({ p: _ignored, ...payload }: PlausibleRequestPayload) => ({
          ...payload,
          u: cleanUrl(payload.u),
          r: cleanReferrer(payload.r, new URL(payload.u).origin),
        }),
      });
      return t;
    });
    return tracker;
  };
  const send = async (name: string, path: string, interactive: boolean) => {
    if (!config || !(await deps.allowed())) return;
    const t = await ready();
    t.track(name, { url: `${window.location.origin}${path}`, interactive });
  };
  return {
    enabled: config !== null,
    /** A pageview of a public page, by its clean path (`pageviewPath`). */
    pageview: (path: string) => send('pageview', path, true),
    /** A funnel event, on the current page's clean path. Never awaited by callers. */
    event: (name: FunnelEvent) => send(name, cleanPath(window.location.pathname), true),
  };
}

export const analytics = createAnalytics(analyticsConfig(), {
  loadTracker: () => import('@plausible-analytics/tracker'),
  allowed: analyticsAllowed,
});
