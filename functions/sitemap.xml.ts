import { apiSitemap } from '../apps/web/edge/edge';
import type { PagesFunction } from '../apps/web/edge/pages';

// `/sitemap.xml` (PP1.14-S04, D-593): the sitemap index (profiles, projects, opportunities).
export const onRequestGet: PagesFunction = ({ request, env }) => apiSitemap('index', request, env);
