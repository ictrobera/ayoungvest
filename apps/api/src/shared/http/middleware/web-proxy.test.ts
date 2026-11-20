import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { CLIENT_IP_HEADER, PROXY_SECRET_HEADER, webProxyClientIp } from './web-proxy.js';

// The web relay's visitor IP (D-196, D-416): trusted only with a matching secret; both headers
// never reach later middleware.

const SECRET = 's'.repeat(40);
const OLD = 'o'.repeat(40);

function app(secrets: readonly string[], trustProxy = 0) {
  const a = express();
  a.set('trust proxy', trustProxy);
  a.use(webProxyClientIp(secrets));
  a.get('/ip', (req, res) =>
    res.json({
      ip: req.ip,
      secret: req.headers[PROXY_SECRET_HEADER] ?? null,
      clientIp: req.headers[CLIENT_IP_HEADER] ?? null,
    }),
  );
  return a;
}
const via = (a: express.Express, secret?: string, ip = '196.188.1.20') => {
  const r = request(a).get('/ip').set(CLIENT_IP_HEADER, ip);
  return secret === undefined ? r : r.set(PROXY_SECRET_HEADER, secret);
};

describe('[D-416] web relay client IP', () => {
  it('uses the relay IP with a matching secret, and removes both headers', async () => {
    const res = await via(app([SECRET]), SECRET).expect(200);
    expect(res.body).toEqual({ ip: '196.188.1.20', secret: null, clientIp: null });
  });

  it('accepts any configured secret (rotation) and IPv6', async () => {
    const a = app([SECRET, OLD]);
    expect((await via(a, OLD, '2001:db8::7').expect(200)).body.ip).toBe('2001:db8::7');
  });

  it('ignores the IP header without the secret, with a wrong one, or with none configured', async () => {
    for (const [a, secret] of [
      [app([SECRET]), undefined],
      [app([SECRET]), 'x'.repeat(40)],
      [app([SECRET]), SECRET.slice(1)],
      [app([]), SECRET],
    ] as const) {
      const res = await via(a, secret).expect(200);
      expect(res.body.ip).not.toBe('196.188.1.20');
      expect(res.body.secret).toBeNull();
      expect(res.body.clientIp).toBeNull();
    }
  });

  it('ignores a value that is not an IP address', async () => {
    const res = await via(app([SECRET]), SECRET, '1.2.3.4, 5.6.7.8').expect(200);
    expect(res.body.ip).not.toBe('1.2.3.4, 5.6.7.8');
  });

  it("without the relay, Render's chain (TRUST_PROXY) decides as before", async () => {
    const res = await request(app([SECRET], 1))
      .get('/ip')
      .set('X-Forwarded-For', '203.0.113.9')
      .expect(200);
    expect(res.body.ip).toBe('203.0.113.9');
  });
});
