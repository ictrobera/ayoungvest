import { describe, expect, it } from 'vitest';

import { onRequest } from '../../../functions/_middleware';

import type { PagesContext } from './pages';

// functions/_middleware.ts (PP1.14-S02, D-595 Q-1): Function responses get the security headers,
// except the API relay.

const run = (path: string, response: Response) =>
  onRequest({
    request: new Request(`https://ayoungvest.pages.dev${path}`),
    env: { ASSETS: { fetch: () => Promise.resolve(new Response()) } },
    params: {},
    next: () => Promise.resolve(response),
  } satisfies PagesContext);

describe('Functions middleware', () => {
  it('adds the headers to a link-preview page and to robots.txt', async () => {
    for (const path of ['/projects/0b0c4d1e-3d2a-4f6b-9c1d-2e3f4a5b6c7d', '/robots.txt']) {
      const response = await run(
        path,
        new Response('ok', { headers: { 'Content-Type': 'text/html' } }),
      );
      expect(response.headers.get('Content-Security-Policy-Report-Only')).toContain(
        "frame-ancestors 'none'",
      );
      expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
      expect(response.headers.get('Content-Type')).toBe('text/html');
    }
  });

  it('leaves the API relay with the API’s own headers', async () => {
    const api = new Response('{}', {
      headers: { 'Content-Security-Policy': "default-src 'none'" },
    });
    const response = await run('/api/v1/health', api);
    expect(response).toBe(api);
    expect(response.headers.get('Content-Security-Policy-Report-Only')).toBeNull();
  });
});
