import { proxyToApi } from '../../apps/web/edge/edge';
import type { PagesFunction } from '../../apps/web/edge/pages';

// `/api/*` on the web app's own address, relayed to the API (D-416). Cloudflare reports the
// visitor's address in CF-Connecting-IP; a client can't set it through Cloudflare's edge.
export const onRequest: PagesFunction = ({ request, env }) =>
  proxyToApi(request, env, request.headers.get('CF-Connecting-IP'));
