import { landingPage, type LandingEnv } from '../apps/web/edge/landing';
import type { PagesFunction } from '../apps/web/edge/pages';

// `/`: the landing page's prerendered HTML for visitors (PP1.14-S05b, D-599).
export const onRequestGet: PagesFunction = ({ request, env }) =>
  landingPage(request, env as LandingEnv);
