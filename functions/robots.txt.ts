import { robotsTxt } from '../apps/web/edge/edge';
import type { PagesFunction } from '../apps/web/edge/pages';

// `/robots.txt` (PP1.14-S04, D-593): built from the request's origin, so the sitemap line is right
// on pages.dev today and on the domain later.
export const onRequestGet: PagesFunction = ({ request }) => robotsTxt(request);
