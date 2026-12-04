import type { PagesEnv } from './pages';

// `/` for visitors (PP1.14-S05b, D-598 Q-4, D-599): the app's shell with the landing page's
// prerendered HTML inside <div id="root"> (dist/prerender/landing.html, written at build time), so
// crawlers and link previews see the content. Members (a session cookie) get the plain shell: the
// app sends them to /home. Other paths never come here; they keep the shell, as does the
// service worker. The app renders over the HTML once it is ready (main.tsx).

export const LANDING_FRAGMENT_PATH = '/prerender/landing.html';
const ROOT = '<div id="root"></div>';

export type LandingEnv = PagesEnv & {
  /** The API's session cookie name (SESSION_COOKIE_NAME); `av_sid` by default. */
  SESSION_COOKIE_NAME?: string;
};

export function hasSessionCookie(request: Request, name = 'av_sid'): boolean {
  const cookies = request.headers.get('cookie') ?? '';
  return cookies.split(';').some((part) => part.trim().startsWith(`${name}=`));
}

export async function landingPage(request: Request, env: LandingEnv): Promise<Response> {
  const shell = await env.ASSETS.fetch(new URL('/', request.url));
  if (!shell.ok || hasSessionCookie(request, env.SESSION_COOKIE_NAME)) return shell;
  const fragment = await env.ASSETS.fetch(new URL(LANDING_FRAGMENT_PATH, request.url));
  const html = await shell.text();
  if (!fragment.ok || !html.includes(ROOT)) {
    return new Response(html, { status: shell.status, headers: shell.headers });
  }
  const page = html.replace(
    ROOT,
    `<div id="root" data-prerendered="landing">${await fragment.text()}</div>`,
  );
  const headers = new Headers(shell.headers);
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.delete('Content-Length');
  headers.append('Vary', 'Cookie'); // members get the plain shell
  return new Response(page, { status: 200, headers });
}
