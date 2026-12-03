import { describe, expect, it } from 'vitest';

import { hasSessionCookie, LANDING_FRAGMENT_PATH, landingPage, type LandingEnv } from './landing';

// `/` with the prerendered landing for visitors (PP1.14-S05b, D-599).

const SHELL =
  '<!doctype html><html><body><div id="root"></div><script src="/a.js"></script></body></html>';
const FRAGMENT = '<main><h1>Build it here</h1></main>';

function env(assets: Record<string, Response | undefined>): LandingEnv {
  return {
    ASSETS: {
      fetch: (input) => {
        const path = new URL(String(input instanceof Request ? input.url : input)).pathname;
        return Promise.resolve(assets[path]?.clone() ?? new Response('missing', { status: 404 }));
      },
    },
  };
}
const html = (body: string) =>
  new Response(body, {
    headers: { 'Content-Type': 'text/html', 'Cache-Control': 'public, max-age=0' },
  });

describe('landingPage', () => {
  it('puts the prerendered landing into the shell for a visitor', async () => {
    const response = await landingPage(
      new Request('https://ayoungvest.pages.dev/'),
      env({ '/': html(SHELL), [LANDING_FRAGMENT_PATH]: html(FRAGMENT) }),
    );
    const body = await response.text();
    expect(body).toContain(`<div id="root" data-prerendered="landing">${FRAGMENT}</div>`);
    expect(body).toContain('<script src="/a.js"></script>');
    expect(response.headers.get('Vary')).toContain('Cookie');
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=0');
  });

  it('gives a member (session cookie) the plain shell', async () => {
    const request = new Request('https://ayoungvest.pages.dev/', {
      headers: { Cookie: 'theme=dark; av_sid=abc' },
    });
    const response = await landingPage(
      request,
      env({ '/': html(SHELL), [LANDING_FRAGMENT_PATH]: html(FRAGMENT) }),
    );
    expect(await response.text()).toBe(SHELL);
  });

  it('falls back to the shell when the fragment is missing', async () => {
    const response = await landingPage(
      new Request('https://ayoungvest.pages.dev/'),
      env({ '/': html(SHELL) }),
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(SHELL);
  });

  it('reads the session cookie by its configured name only', () => {
    const request = new Request('https://x.test/', {
      headers: { Cookie: 'other_sid=1; xav_sid=2' },
    });
    expect(hasSessionCookie(request)).toBe(false);
    expect(hasSessionCookie(request, 'other_sid')).toBe(true);
  });
});
