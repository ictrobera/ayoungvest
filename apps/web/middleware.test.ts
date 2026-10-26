// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { config, proxyToApi, upstreamOrigin } from './middleware';

// Vercel Routing Middleware (PM0.3-S07): origin selection, rewrite target and the 502 fallback.

const PROD = { VERCEL_ENV: 'production', API_ORIGIN: 'https://ayoungvest-api.onrender.com' };
const rewriteTarget = (response: Response) => response.headers.get('x-middleware-rewrite');

describe('upstreamOrigin', () => {
  it('production uses API_ORIGIN', () => {
    expect(upstreamOrigin(PROD)).toBe('https://ayoungvest-api.onrender.com');
  });

  it('a PR preview uses its Render PR API (template or default)', () => {
    expect(upstreamOrigin({ VERCEL_ENV: 'preview', VERCEL_GIT_PULL_REQUEST_ID: '44' })).toBe(
      'https://ayoungvest-api-pr-44.onrender.com',
    );
    expect(
      upstreamOrigin({
        VERCEL_ENV: 'preview',
        VERCEL_GIT_PULL_REQUEST_ID: '7',
        API_PREVIEW_ORIGIN_TEMPLATE: 'https://api-pr-{pr}.example.com',
      }),
    ).toBe('https://api-pr-7.example.com');
  });

  it('a preview without a PR (branch deployment) falls back to API_ORIGIN', () => {
    expect(upstreamOrigin({ ...PROD, VERCEL_ENV: 'preview' })).toBe(PROD.API_ORIGIN);
  });

  it('rejects a non-numeric PR id, a missing origin and a non-http origin', () => {
    expect(
      upstreamOrigin({ VERCEL_ENV: 'preview', VERCEL_GIT_PULL_REQUEST_ID: '1.evil.com' }),
    ).toBeNull();
    expect(upstreamOrigin({ VERCEL_ENV: 'production' })).toBeNull();
    expect(upstreamOrigin({ API_ORIGIN: 'javascript:alert(1)' })).toBeNull();
    expect(upstreamOrigin({ API_ORIGIN: 'not a url' })).toBeNull();
  });
});

describe('proxyToApi', () => {
  it('rewrites to the upstream with the path and query preserved', () => {
    const response = proxyToApi(new Request('https://web.example/api/v1/projects?limit=5'), PROD);
    expect(rewriteTarget(response)).toBe(
      'https://ayoungvest-api.onrender.com/api/v1/projects?limit=5',
    );
  });

  it('answers 502 with the error envelope when no origin is configured', async () => {
    const response = proxyToApi(new Request('https://web.example/api/v1/health'), {});
    expect(response.status).toBe(502);
    const body = (await response.json()) as { error: { code: string; requestId: string } };
    expect(body.error.code).toBe('UPSTREAM_UNAVAILABLE');
    expect(body.error.requestId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('only runs for /api/*', () => {
    expect(config.matcher).toEqual(['/api/:path*']);
  });
});
