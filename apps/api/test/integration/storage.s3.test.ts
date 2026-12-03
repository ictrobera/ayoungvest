import { randomUUID } from 'node:crypto';

import { afterAll, describe, expect, it } from 'vitest';

import { buildTestApp } from '../helpers/app.js';

// Storage contract test against the local / CI RustFS (PM0.2-S09, D-150): upload, download,
// public vs private access and signed-URL expiry, using only the standard S3 API.

const { container } = buildTestApp();
const { storage, config } = container;
const run = randomUUID();
const created: { bucket: 'public' | 'private'; key: string }[] = [];
const key = (name: string) => `test-${run.slice(0, 8)}/${name}`;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function put(bucket: 'public' | 'private', name: string, body: string, type: string) {
  const k = key(name);
  await storage.put({ bucket, key: k, body: Buffer.from(body), contentType: type });
  created.push({ bucket, key: k });
  return k;
}

afterAll(async () => {
  for (const object of created) await storage.delete(object);
  await container.lifecycle.shutdown();
});

describe('S3Storage (real RustFS)', () => {
  it('serves a public object anonymously at publicUrl with the same bytes and content type', async () => {
    const k = await put('public', 'hello.txt', 'hello public', 'text/plain');

    const res = await fetch(storage.publicUrl(k));

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/plain');
    expect(await res.text()).toBe('hello public');
  });

  it('[PERF-04] public objects are cached for a year, immutable; private ones are not (PP1.14-S05a)', async () => {
    const pub = await put('public', 'avatar.webp', 'a', 'image/webp');
    const res = await fetch(storage.publicUrl(pub));
    expect(res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');

    const priv = await put('private', 'doc.pdf', 'b', 'application/pdf');
    const signed = await fetch(await storage.getSignedUrl(priv, 60));
    expect(signed.headers.get('cache-control') ?? '').not.toContain('immutable');
  });

  it('denies anonymous access to a private object and serves it through a signed URL', async () => {
    const k = await put('private', 'secret.json', '{"a":1}', 'application/json');
    const plain = `${config.S3_ENDPOINT}/${config.S3_BUCKET_PRIVATE}/${k}`;

    expect((await fetch(plain)).status).toBe(403);
    const signed = await fetch(await storage.getSignedUrl(k, 60));
    expect(signed.status).toBe(200);
    expect(signed.headers.get('content-type')).toBe('application/json');
    expect(await signed.text()).toBe('{"a":1}');
  });

  it('stops serving a signed URL after its TTL', async () => {
    const k = await put('private', 'short.txt', 'short-lived', 'text/plain');
    const url = await storage.getSignedUrl(k, 1);

    await sleep(2_100);

    expect((await fetch(url)).status).toBe(403);
  });

  it('removes objects on delete, and deleting a missing key succeeds', async () => {
    const pub = await put('public', 'gone.txt', 'x', 'text/plain');
    const priv = await put('private', 'gone.txt', 'x', 'text/plain');
    const signed = await storage.getSignedUrl(priv, 60);

    await storage.delete({ bucket: 'public', key: pub });
    await storage.delete({ bucket: 'private', key: priv });

    expect((await fetch(storage.publicUrl(pub))).status).toBe(404);
    expect([403, 404]).toContain((await fetch(signed)).status);
    await expect(
      storage.delete({ bucket: 'private', key: key('never-existed.txt') }),
    ).resolves.toBeUndefined();
  });
});
