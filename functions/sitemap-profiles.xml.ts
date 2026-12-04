import { apiSitemap } from '../apps/web/edge/edge';
import type { PagesFunction } from '../apps/web/edge/pages';

// `/sitemap-profiles.xml` (PP1.14-S04, D-593): the API's profiles sitemap, relayed.
export const onRequestGet: PagesFunction = ({ request, env }) =>
  apiSitemap('profiles', request, env);
