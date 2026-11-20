import { profilePage } from '../../apps/web/edge/edge';
import type { PagesFunction } from '../../apps/web/edge/pages';

// `/u/:id`: the app with link-preview tags for a public profile (PP1.3-S07, D-416).
export const onRequestGet: PagesFunction = ({ request, env }) =>
  profilePage(request, env, () => env.ASSETS.fetch(new URL('/', request.url)));
