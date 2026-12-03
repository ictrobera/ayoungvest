// @vitest-environment node
import { describe, expect, it } from 'vitest';

import {
  apiSitemap,
  CLIENT_IP_HEADER,
  escapeHtml,
  opportunitiesSitemap,
  opportunityPage,
  profilePage,
  projectPage,
  PROXY_SECRET_HEADER,
  proxyToApi,
  robotsTxt,
  SERVICE_UNAVAILABLE_RETRY_SEC,
  upstreamOrigin,
} from './edge';

// The web app's edge code (PM0.3-S07; Cloudflare Pages Functions since D-416): the API origin,
// the /api relay with its secret visitor-IP headers, and the link-preview pages.

const PROD = { API_ORIGIN: 'https://ayoungvest-api.onrender.com' };
const SECRET = 's'.repeat(40);
const index = (html: string) => () => Promise.resolve(new Response(html));

describe('upstreamOrigin', () => {
  it('uses API_ORIGIN, as an origin', () => {
    expect(upstreamOrigin({ API_ORIGIN: 'https://ayoungvest-api.onrender.com/x/' })).toBe(
      'https://ayoungvest-api.onrender.com',
    );
  });

  it('rejects a missing origin and a non-http origin', () => {
    expect(upstreamOrigin({})).toBeNull();
    expect(upstreamOrigin({ API_ORIGIN: 'javascript:alert(1)' })).toBeNull();
    expect(upstreamOrigin({ API_ORIGIN: 'not a url' })).toBeNull();
  });
});

describe('[D-416] proxyToApi', () => {
  function upstream(answer = () => new Response('{}', { status: 200 })) {
    const seen: { url: string; init: RequestInit }[] = [];
    const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      seen.push({ url: String(input), init: init ?? {} });
      return answer();
    }) as typeof fetch;
    return { impl, seen };
  }

  it('relays method, path, query, cookies and body, with the secret and the visitor IP', async () => {
    const { impl, seen } = upstream();
    const request = new Request('https://web.example/api/v1/projects?limit=5', {
      method: 'POST',
      headers: { Cookie: 'av_sid=abc', 'Content-Type': 'application/json', 'X-CSRF-Token': 't' },
      body: '{"a":1}',
    });
    await proxyToApi(request, { ...PROD, WEB_PROXY_SECRET: SECRET }, '196.188.1.20', impl);
    const [call] = seen;
    expect(call?.url).toBe('https://ayoungvest-api.onrender.com/api/v1/projects?limit=5');
    expect(call?.init.method).toBe('POST');
    expect(call?.init.redirect).toBe('manual');
    const headers = new Headers(call?.init.headers);
    expect(headers.get('cookie')).toBe('av_sid=abc');
    expect(headers.get('x-csrf-token')).toBe('t');
    expect(headers.get(PROXY_SECRET_HEADER)).toBe(SECRET);
    expect(headers.get(CLIENT_IP_HEADER)).toBe('196.188.1.20');
    expect(await new Response(call?.init.body).text()).toBe('{"a":1}');
  });

  it("drops a browser's own relay headers, host and the platform's headers", async () => {
    const { impl, seen } = upstream();
    const request = new Request('https://web.example/api/v1/health', {
      headers: {
        [PROXY_SECRET_HEADER]: 'forged',
        [CLIENT_IP_HEADER]: '1.2.3.4',
        'CF-Connecting-IP': '196.188.1.20',
      },
    });
    await proxyToApi(request, PROD, '196.188.1.20', impl);
    const headers = new Headers(seen[0]?.init.headers);
    expect(headers.get(PROXY_SECRET_HEADER)).toBeNull(); // no secret configured: none sent
    expect(headers.get(CLIENT_IP_HEADER)).toBeNull();
    expect(headers.get('cf-connecting-ip')).toBeNull();
    expect(headers.get('host')).toBeNull();
    expect(seen[0]?.init.body).toBeUndefined();
  });

  it('passes the answer back (cookies included) and keeps it out of caches', async () => {
    const answer = new Response('{"data":1}', { status: 201 });
    answer.headers.append('Set-Cookie', 'av_sid=new; HttpOnly; Secure; Path=/');
    const { impl } = upstream(() => answer);
    const res = await proxyToApi(new Request('https://web.example/api/v1/x'), PROD, null, impl);
    expect(res.status).toBe(201);
    expect(res.headers.get('set-cookie')).toContain('av_sid=new');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.text()).toBe('{"data":1}');
  });

  describe('[D-421] the host answering instead of the API', () => {
    const relay = (answer: () => Response) =>
      proxyToApi(
        new Request('https://web.example/api/v1/auth/sign-in'),
        PROD,
        null,
        upstream(answer).impl,
      );
    const expect503 = async (res: Response, upstreamStatus?: number) => {
      expect(res.status).toBe(503);
      expect(res.headers.get('retry-after')).toBe(String(SERVICE_UNAVAILABLE_RETRY_SEC));
      expect(res.headers.get('cache-control')).toBe('no-store');
      const body = (await res.json()) as { error: { code: string; details?: unknown } };
      expect(body.error.code).toBe('SERVICE_UNAVAILABLE');
      expect(body.error.details).toEqual(
        upstreamStatus === undefined ? undefined : { upstreamStatus },
      );
    };

    it("turns Render's plain-text 429 and an HTML challenge page into a JSON 503", async () => {
      const hibernating = () =>
        new Response('Too Many Requests', {
          status: 429,
          headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'x-render-routing': 'hibernate-rate-limited',
          },
        });
      await expect503(await relay(hibernating), 429);
      const challenge = () =>
        new Response('<!DOCTYPE html><title>Just a moment...</title>', {
          status: 503,
          headers: { 'Content-Type': 'text/html; charset=UTF-8', 'Cf-Mitigated': 'challenge' },
        });
      await expect503(await relay(challenge), 503);
    });

    it('answers 503 when the API cannot be reached', async () => {
      await expect503(
        await relay(() => {
          throw new TypeError('fetch failed');
        }),
      );
    });

    it("passes the API's own JSON errors through, 429 and 500 included", async () => {
      for (const status of [429, 500]) {
        const res = await relay(() =>
          Response.json({ error: { code: 'RATE_LIMITED' } }, { status }),
        );
        expect(res.status).toBe(status);
        expect(((await res.json()) as { error: { code: string } }).error.code).toBe('RATE_LIMITED');
      }
    });
  });

  it('answers 502 with the error envelope when no origin is configured', async () => {
    const response = await proxyToApi(new Request('https://web.example/api/v1/health'), {}, null);
    expect(response.status).toBe(502);
    const body = (await response.json()) as { error: { code: string; requestId: string } };
    expect(body.error.code).toBe('UPSTREAM_UNAVAILABLE');
    expect(body.error.requestId).toMatch(/^[0-9a-f-]{36}$/);
  });
});

// Profile pages (PP1.3-S07, PRF-06, D-j).
describe('profilePage', () => {
  const ID = '01234567-89ab-7def-8123-456789abcdef';
  const INDEX =
    '<html><head><!--av:meta:start--><title>AyoungVest</title>' +
    '<meta name="description" content="Default description." />' +
    '<meta property="og:title" content="AyoungVest" /><!--av:meta:end--></head><body></body></html>';
  const request = (id = ID) => new Request(`https://app.example.com/u/${id}`);
  const json = (body: unknown) =>
    new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });

  /** Serves index.html and answers the meta call with `meta` (or runs `onMeta`). */
  function fakeFetch(onMeta: (url: string, init?: RequestInit) => Promise<Response> | Response) {
    const calls: string[] = [];
    const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push(url);
      if (url.endsWith('/index.html')) return new Response(INDEX);
      return onMeta(url, init);
    }) as typeof fetch;
    return { impl, calls };
  }

  it('a public profile gets its escaped tags and no noindex', async () => {
    const { impl, calls } = fakeFetch(() =>
      json({
        data: {
          indexable: true,
          name: 'Tigist "<script>alert(1)</script>"',
          headline: 'Soil & sensors',
          avatarUrl: 'https://cdn.example.com/avatars/a.webp',
        },
      }),
    );
    const res = await profilePage(request(), PROD, index(INDEX), impl);
    const html = await res.text();
    expect(calls).toContain(`${PROD.API_ORIGIN}/api/v1/profiles/${ID}/meta`);
    expect(res.headers.get('x-robots-tag')).toBeNull();
    expect(html).toContain(
      '<title>Tigist &quot;&lt;script&gt;alert(1)&lt;/script&gt;&quot; — AyoungVest</title>',
    );
    expect(html).not.toContain('<script>');
    expect(html).toContain('<meta property="og:description" content="Soil &amp; sensors" />');
    expect(html).toContain(`<meta property="og:url" content="https://app.example.com/u/${ID}" />`);
    expect(html).toContain(
      '<meta property="og:image" content="https://cdn.example.com/avatars/a.webp" />',
    );
    expect(html).toContain('<meta property="og:type" content="profile" />');
    expect(html).not.toContain('content="AyoungVest"'); // the generic block is replaced
  });

  it('without a headline, the default description is kept', async () => {
    const { impl } = fakeFetch(() =>
      json({ data: { indexable: true, name: 'Tigist', headline: null, avatarUrl: null } }),
    );
    const html = await (await profilePage(request(), PROD, index(INDEX), impl)).text();
    expect(html).toContain('<meta property="og:description" content="Default description." />');
    expect(html).not.toContain('og:image');
  });

  it.each([
    ['not indexable', () => json({ data: { indexable: false } })],
    ['an API error', () => new Response('nope', { status: 500 })],
    ['a network failure', () => Promise.reject(new TypeError('fetch failed'))],
  ])('%s: the generic tags and noindex', async (_case, onMeta) => {
    const { impl } = fakeFetch(onMeta);
    const res = await profilePage(request(), PROD, index(INDEX), impl);
    expect(res.status).toBe(200);
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    expect(await res.text()).toBe(INDEX);
  });

  it('gives up on the API after 1 second (generic tags, noindex)', async () => {
    const { impl } = fakeFetch(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    const started = Date.now();
    const res = await profilePage(request(), PROD, index(INDEX), impl);
    expect(Date.now() - started).toBeLessThan(2_500);
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
  });

  it('does not call the API for a malformed id or without an API origin', async () => {
    for (const [req, env] of [
      [request('<script>'), PROD],
      [request(), {}],
    ] as const) {
      const { impl, calls } = fakeFetch(() => json({ data: { indexable: true } }));
      const res = await profilePage(req, env, index(INDEX), impl);
      expect(calls.filter((c) => c.includes('/meta'))).toEqual([]);
      expect(res.headers.get('x-robots-tag')).toBe('noindex');
    }
  });
});

describe('projectPage (PP1.6-S08)', () => {
  const ID = '01234567-89ab-7def-8123-456789abcdef';
  const INDEX =
    '<html><head><!--av:meta:start--><title>AyoungVest</title>' +
    '<meta name="description" content="Default description." /><!--av:meta:end--></head></html>';
  const request = () => new Request(`https://app.example.com/projects/${ID}`);
  function fakeFetch(meta: () => Response | Promise<Response>) {
    const calls: string[] = [];
    const impl = (async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      return url.endsWith('/index.html') ? new Response(INDEX) : meta();
    }) as typeof fetch;
    return { impl, calls };
  }
  const json = (body: unknown) => new Response(JSON.stringify({ data: body }));

  it('a previewable project gets its escaped tags and the stable image link', async () => {
    const image = `https://api.example.com/api/v1/projects/${ID}/og-image`;
    const { impl, calls } = fakeFetch(() =>
      json({
        indexable: true,
        title: 'Soil <sensors>',
        summary: 'Cheap & simple',
        primarySector: 'Agriculture and food',
        stage: 'Idea',
        imageUrl: image,
      }),
    );
    const res = await projectPage(request(), PROD, index(INDEX), impl);
    const html = await res.text();
    expect(calls).toContain(`${PROD.API_ORIGIN}/api/v1/projects/${ID}/meta`);
    expect(res.headers.get('x-robots-tag')).toBeNull();
    expect(html).toContain('<title>Soil &lt;sensors&gt; — AyoungVest</title>');
    expect(html).toContain(
      '<meta property="og:description" content="Cheap &amp; simple (Agriculture and food, Idea)" />',
    );
    expect(html).toContain(`<meta property="og:image" content="${image}" />`);
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image" />');
  });

  it.each([
    ['not previewable', () => json({ indexable: false })],
    ['an API error', () => new Response('nope', { status: 500 })],
  ])('%s: the generic tags and noindex', async (_case, meta) => {
    const res = await projectPage(request(), PROD, index(INDEX), fakeFetch(meta).impl);
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    expect(await res.text()).toBe(INDEX);
  });
});

// Hub listings (PP1.10-S05b, D-422): indexable, preview only (noindex) or generic (noindex).
describe('opportunityPage (PP1.10-S05b)', () => {
  const ID = '01234567-89ab-7def-8123-456789abcdef';
  const INDEX =
    '<html><head><!--av:meta:start--><title>AyoungVest</title>' +
    '<meta name="description" content="Default description." /><!--av:meta:end--></head></html>';
  const request = () => new Request(`https://app.example.com/opportunities/${ID}`);
  const meta = (body: unknown) => {
    const calls: string[] = [];
    const impl = (async (input: RequestInfo | URL) => {
      calls.push(String(input));
      return new Response(JSON.stringify({ data: body }));
    }) as typeof fetch;
    return { impl, calls };
  };
  const preview = {
    title: 'Green <Seed> Grant',
    organizationName: 'Example & Co',
    type: 'Grant',
    deadline: 'Deadline: 31 Jan 2027 (end of day, EAT)',
    verification: 'Verified by curators on 25 Nov 2026',
    description: 'Seed funding for farmers.',
    imageUrl: 'https://app.example.com/og-default.png',
  };

  it('an open verified listing gets escaped tags, a canonical link and may be indexed', async () => {
    const { impl, calls } = meta({ preview: 'indexable', ...preview });
    const res = await opportunityPage(request(), PROD, index(INDEX), impl);
    const html = await res.text();
    expect(calls).toEqual([`${PROD.API_ORIGIN}/api/v1/opportunities/${ID}/meta`]);
    expect(res.headers.get('x-robots-tag')).toBeNull();
    expect(html).toContain('<title>Green &lt;Seed&gt; Grant — AyoungVest</title>');
    expect(html).toContain(
      '<meta property="og:description" content="Example &amp; Co · Grant · Deadline: 31 Jan 2027 (end of day, EAT) · Verified by curators on 25 Nov 2026 Seed funding for farmers." />',
    );
    expect(html).toContain(
      `<link rel="canonical" href="https://app.example.com/opportunities/${ID}" />`,
    );
  });

  it('an open unverified listing keeps its preview but is noindex', async () => {
    const res = await opportunityPage(
      request(),
      PROD,
      index(INDEX),
      meta({
        preview: 'preview_only',
        ...preview,
        verification: 'Not yet verified — check the official source before applying.',
      }).impl,
    );
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    expect(await res.text()).toContain(
      'Not yet verified — check the official source before applying.',
    );
  });

  it('anything else gets the generic tags and noindex', async () => {
    const res = await opportunityPage(
      request(),
      PROD,
      index(INDEX),
      meta({ preview: 'none' }).impl,
    );
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    expect(await res.text()).toContain('<title>AyoungVest</title>');
  });
});

describe('opportunitiesSitemap (A-7, D-430)', () => {
  it("relays the API's sitemap", async () => {
    const seen: string[] = [];
    const impl = (async (input: RequestInfo | URL) => {
      seen.push(String(input));
      return new Response('<urlset/>', {
        headers: { 'Content-Type': 'application/xml', 'Cache-Control': 'public, max-age=3600' },
      });
    }) as typeof fetch;
    const res = await opportunitiesSitemap(
      new Request('https://app.example.com/sitemap-opportunities.xml'),
      PROD,
      impl,
    );
    expect(seen).toEqual([`${PROD.API_ORIGIN}/api/v1/sitemaps/opportunities.xml`]);
    expect(res.headers.get('cache-control')).toBe('public, max-age=3600');
    expect(await res.text()).toBe('<urlset/>');
  });
});

describe('escapeHtml', () => {
  it('escapes the five HTML-special characters', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;',
    );
  });
});

describe('apiSitemap and robotsTxt (PP1.14-S04, D-593)', () => {
  it.each([
    ['index', '/sitemap.xml'],
    ['profiles', '/sitemap-profiles.xml'],
    ['projects', '/sitemap-projects.xml'],
  ] as const)("relays the API's %s sitemap from %s, without the query", async (name, path) => {
    const seen: string[] = [];
    const impl = (async (input: RequestInfo | URL) => {
      seen.push(String(input));
      return new Response('<urlset/>', { headers: { 'Content-Type': 'application/xml' } });
    }) as typeof fetch;
    const res = await apiSitemap(
      name,
      new Request(`https://app.example.com${path}?x=1`),
      PROD,
      impl,
    );
    expect(seen).toEqual([`${PROD.API_ORIGIN}/api/v1/sitemaps/${name}.xml`]);
    expect(res.headers.get('content-type')).toBe('application/xml');
  });

  it('writes robots.txt with the sitemap on the request origin', async () => {
    for (const origin of ['https://ayoungvest.pages.dev', 'https://www.example.org']) {
      const res = robotsTxt(new Request(`${origin}/robots.txt`));
      expect(res.headers.get('content-type')).toBe('text/plain; charset=utf-8');
      const text = await res.text();
      expect(text.startsWith('User-agent: *\n')).toBe(true);
      expect(text).toContain(`Sitemap: ${origin}/sitemap.xml`);
      for (const path of ['/admin', '/settings', '/api/', '/onboarding', '/projects/*/edit']) {
        expect(text).toContain(`Disallow: ${path}\n`);
      }
      // Public pages stay crawlable.
      for (const path of ['/u/', '/projects\n', '/opportunities\n', 'Disallow: /\n']) {
        expect(text).not.toContain(path);
      }
    }
  });
});
