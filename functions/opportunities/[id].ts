import { isUuid, opportunityPage } from '../../apps/web/edge/edge';
import type { PagesFunction } from '../../apps/web/edge/pages';

// `/opportunities/:id`: the app with link-preview tags for an open listing (PP1.10-S05b, D-422).
// Other single-segment paths (`/opportunities/saved`) are the app's own.
export const onRequestGet: PagesFunction = ({ request, env, params, next }) =>
  typeof params.id === 'string' && isUuid(params.id)
    ? opportunityPage(request, env, () => env.ASSETS.fetch(new URL('/', request.url)))
    : next();
