import type { EdgeEnv } from './edge';

// The parts of Cloudflare Pages Functions' context the app uses (D-416), typed here instead of
// adding @cloudflare/workers-types.

export type PagesEnv = EdgeEnv & {
  /** The static assets of this deployment (index.html and the built app). */
  ASSETS: { fetch: (input: Request | URL | string) => Promise<Response> };
};

export type PagesContext = {
  request: Request;
  env: PagesEnv;
  params: Record<string, string | string[]>;
  /** Passes the request on to the static assets. */
  next: () => Promise<Response>;
};

export type PagesFunction = (context: PagesContext) => Response | Promise<Response>;
