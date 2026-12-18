import { describe, expect, it } from 'vitest';

import { API_REWRITES, htaccessFile, SESSION_COOKIE, webHeadersJson } from './htaccess';
import { securityHeaders } from './security-headers';

// PP1.14-Y5 (D-666). The rules themselves run on Apache httpd in tools/ops/htaccess-test.mjs.
describe('htaccessFile', () => {
  const file = htaccessFile();
  const lines = file.split('\n');
  const at = (text: string) => lines.findIndex((line) => line.includes(text));

  it('sends every security header outside /api, values quoted', () => {
    for (const [name, value] of Object.entries(securityHeaders())) {
      expect(file).toContain(
        `Header always set ${name} "${value.replaceAll('"', '\\"')}" env=!AV_API`,
      );
    }
    expect(file).toContain('SetEnvIf Request_URI "^/api(/|$)" AV_API');
  });

  it('leaves /api alone before any other rule, and falls back to the app last', () => {
    const api = at('RewriteRule ^api(/|$) - [L]');
    const firstRule = lines.findIndex((line) => line.startsWith('RewriteRule'));
    expect(api).toBe(firstRule);
    for (const [pattern, target] of API_REWRITES) {
      expect(at(`RewriteRule ${pattern} ${target} [L]`)).toBeGreaterThan(api);
    }
    expect(at('RewriteRule ^ /index.html [L]')).toBeGreaterThan(at('RewriteRule ^assets/ - [L]'));
  });

  it('gives visitors the landing page and members the app', () => {
    expect(file).toContain(`RewriteCond %{HTTP_COOKIE} !(^|;\\s*)${SESSION_COOKIE}=`);
    expect(at('RewriteRule ^$ /landing.html [L]')).toBe(
      at(`RewriteCond %{HTTP_COOKIE} !(^|;\\s*)${SESSION_COOKIE}=`) + 1,
    );
  });

  it('keeps the build files private', () => {
    expect(file).toMatch(
      /RewriteRule \^\(_headers\|_routes\\\.json\|web-headers\\\.json\|prerender\/\) - \[R=404,L\]/,
    );
  });
});

describe('webHeadersJson', () => {
  it('holds the same headers', () => {
    expect(JSON.parse(webHeadersJson())).toEqual(securityHeaders());
  });
});
