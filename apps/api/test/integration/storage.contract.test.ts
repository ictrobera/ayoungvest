import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { Storage } from '../../src/shared/application/ports.js';
import { buildTestApp } from '../helpers/app.js';
import { buildDiskTestApp } from '../helpers/disk-storage.js';

// One storage contract, two adapters (PP1.14-Y1, D-646): the S3 adapter on the local RustFS and
// the disk adapter served by the API's /files routes must behave the same for every caller:
// public URLs, signed links that expire, download names, streamed files, copies and deletion.

type Setup = { storage: Storage; close: () => Promise<void> };

const adapters: [string, () => Promise<Setup>][] = [
  [
    's3 (RustFS)',
    async () => {
      const { container } = buildTestApp();
      return { storage: container.storage, close: () => container.lifecycle.shutdown() };
    },
  ],
  [
    'disk',
    async () => {
      const app = await buildDiskTestApp();
      return { storage: app.container.storage, close: app.close };
    },
  ],
];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const readAll = async (stream: AsyncIterable<Uint8Array> | null) => {
  if (!stream) return null;
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString('utf8');
};

describe.each(adapters)('Storage contract: %s', (_name, setup) => {
  let storage: Storage;
  let close: () => Promise<void>;
  let scratch: string;
  const run = randomUUID().slice(0, 8);
  const key = (name: string) => `test-${run}/${name}`;
  const created: { bucket: 'public' | 'private'; key: string }[] = [];
  const put = async (bucket: 'public' | 'private', name: string, body: string, type: string) => {
    const k = key(name);
    await storage.put({ bucket, key: k, body: Buffer.from(body), contentType: type });
    created.push({ bucket, key: k });
    return k;
  };

  beforeAll(async () => {
    ({ storage, close } = await setup());
    scratch = await mkdtemp(join(tmpdir(), 'av-contract-'));
  });
  afterAll(async () => {
    for (const object of created) await storage.delete(object);
    await rm(scratch, { recursive: true, force: true });
    await close();
  });

  it('[PERF-04] serves a public object at publicUrl: same bytes and type, cached for a year', async () => {
    const k = await put('public', 'hello.txt', 'hello public', 'text/plain');
    const res = await fetch(storage.publicUrl(k));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/plain');
    expect(res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(await res.text()).toBe('hello public');
  });

  it('serves a private object only through its signed link, without shared caching', async () => {
    const k = await put('private', 'secret.json', '{"a":1}', 'application/json');
    const signed = await fetch(await storage.getSignedUrl(k, 60));
    expect(signed.status).toBe(200);
    expect(signed.headers.get('content-type')).toBe('application/json');
    expect(signed.headers.get('cache-control') ?? '').not.toContain('immutable');
    expect(await signed.text()).toBe('{"a":1}');
    // The link with its signature cut off is refused.
    const bare = new URL(await storage.getSignedUrl(k, 60));
    bare.search = '';
    expect([400, 403]).toContain((await fetch(bare)).status);
  });

  it('a signed link with downloadAs is a download under that name', async () => {
    const k = await put('private', 'export.zip', 'ZIP', 'application/zip');
    const res = await fetch(
      await storage.getSignedUrl(k, 60, { downloadAs: 'attachment; filename="data.zip"' }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="data.zip"');
  });

  it('stops serving a signed link after its TTL', async () => {
    const k = await put('private', 'short.txt', 'short-lived', 'text/plain');
    const url = await storage.getSignedUrl(k, 1);
    await sleep(2_100);
    expect((await fetch(url)).status).toBe(403);
  });

  it('putFile stores a local file; getStream reads it back, or null when missing', async () => {
    const path = join(scratch, 'export.zip');
    await writeFile(path, 'ZIPDATA'.repeat(1000));
    const k = key('export-file.zip');
    await storage.putFile({ bucket: 'private', key: k, path, contentType: 'application/zip' });
    created.push({ bucket: 'private', key: k });
    expect(await readAll(await storage.getStream({ bucket: 'private', key: k }))).toBe(
      'ZIPDATA'.repeat(1000),
    );
    expect(await storage.getStream({ bucket: 'private', key: key('never.zip') })).toBeNull();
  });

  it('copies an object, keeping its type (moderation evidence)', async () => {
    const from = await put('public', 'photo.webp', 'PHOTO', 'image/webp');
    const to = key('evidence-photo.webp');
    await storage.copy({ bucket: 'public', key: from }, { bucket: 'private', key: to });
    created.push({ bucket: 'private', key: to });
    const res = await fetch(await storage.getSignedUrl(to, 60));
    expect(res.headers.get('content-type')).toBe('image/webp');
    expect(await res.text()).toBe('PHOTO');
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

  it('rejects an invalid key before any request', async () => {
    expect(() => storage.publicUrl('../etc/passwd')).toThrow(RangeError);
    await expect(storage.getSignedUrl('a/b/c', 60)).rejects.toThrow(RangeError);
  });
});
