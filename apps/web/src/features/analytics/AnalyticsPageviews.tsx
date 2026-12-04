import { useEffect } from 'react';
import { useLocation } from 'react-router';

import { analytics } from './analytics';
import { pageviewPath } from './paths';

/** Counts a pageview when the path changes to a public page (PP1.14-S07, D-600). Renders nothing. */
export function AnalyticsPageviews() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (!analytics.enabled) return;
    const path = pageviewPath(pathname);
    if (path) void analytics.pageview(path);
  }, [pathname]);
  return null;
}
