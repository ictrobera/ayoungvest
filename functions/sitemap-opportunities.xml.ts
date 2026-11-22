import { opportunitiesSitemap } from '../apps/web/edge/edge';
import type { PagesFunction } from '../apps/web/edge/pages';

// `/sitemap-opportunities.xml` (PP1.10-S05b, A-7, D-430): the API's sitemap of indexable listings,
// relayed until it moves to the public R2 bucket at the same address.
export const onRequestGet: PagesFunction = ({ request, env }) => opportunitiesSitemap(request, env);
