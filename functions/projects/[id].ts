import { isUuid, projectPage } from '../../apps/web/edge/edge';
import type { PagesFunction } from '../../apps/web/edge/pages';

// `/projects/:id`: the app with link-preview tags for a Public summary project (PP1.6-S08,
// D-416). Other single-segment paths (`/projects/new`, `/projects/mine`) are the app's own.
export const onRequestGet: PagesFunction = ({ request, env, params, next }) =>
  typeof params.id === 'string' && isUuid(params.id)
    ? projectPage(request, env, () => env.ASSETS.fetch(new URL('/', request.url)))
    : next();
