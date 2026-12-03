import { apiSitemap } from '../apps/web/edge/edge';
import type { PagesFunction } from '../apps/web/edge/pages';

// `/sitemap-projects.xml` (PP1.14-S04, D-593): the API's projects sitemap, relayed.
export const onRequestGet: PagesFunction = ({ request, env }) =>
  apiSitemap('projects', request, env);
