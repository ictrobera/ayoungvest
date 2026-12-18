import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Readable } from 'node:stream';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { DiskStorage } from './storage.disk.js';

// The disk adapter without HTTP (PP1.14-Y1, D-646): keys, links and the files on disk.
const SECRET = 'unit-test-secret-of-at-least-32-chars';
let dir: string;
let now: number;
let storage: DiskStorage;

const text = async (stream: AsyncIterable<Uint8Array> | null) => {
  if (!stream) return null;
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString('utf8');
};
const linkParts = (url: string) => {
  const u = new URL(url);
  const key = u.pathname.split('/files/private/')[1]!;
  const q = u.searchParams;
  return {
    key,
    exp: q.get('exp')!,
    sig: q.get('sig')!,
    ...(q.has('dl') ? { dl: q.get('dl')! } : {}),
  };
};

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'av-disk-unit-'));
  now = Date.UTC(2026, 11, 13, 9, 0, 0);
  storage = new DiskStorage(
    { STORAGE_DIR: dir, STORAGE_URL_SECRET: SECRET, API_ORIGIN: 'https://api.example.com/' },
    () => now,
  );
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe('DiskStorage', () => {
  it.each([
    '../x',
    'a b/c',
    'noprefix',
    'avatars/../x',
    '/avatars/x.png',
    'Avatars/x.png',
    'a/b/c',
  ])('rejects the key %j before touching the disk', async (key) => {
    expect(() => storage.publicUrl(key)).toThrow(RangeError);
    await expect(storage.getSignedUrl(key, 60)).rejects.toThrow(RangeError);
    await expect(
      storage.put({ bucket: 'public', key, body: Buffer.from('x'), contentType: 'text/plain' }),
    ).rejects.toThrow(RangeError);
    await expect(storage.getStream({ bucket: 'public', key })).rejects.toThrow(RangeError);
    await expect(storage.delete({ bucket: 'public', key })).rejects.toThrow(RangeError);
    expect(await storage.open('public', key)).toBeNull();
    expect(await readdir(dir)).toEqual([]);
  });

  it('rejects a TTL outside 1–3,600 seconds', async () => {
    for (const ttl of [0, 3_601, 1.5]) {
      await expect(storage.getSignedUrl('docs/a.pdf', ttl)).rejects.toThrow(RangeError);
    }
  });

  it('builds the API URLs from API_ORIGIN', async () => {
    expect(storage.publicUrl('avatars/a.webp')).toBe(
      'https://api.example.com/api/v1/files/public/avatars/a.webp',
    );
    expect(await storage.getSignedUrl('docs/a.pdf', 60)).toMatch(
      /^https:\/\/api\.example\.com\/api\/v1\/files\/private\/docs\/a\.pdf\?exp=\d+&sig=[\w-]+$/,
    );
  });

  it('accepts its own link until it expires, and nothing changed', async () => {
    const link = linkParts(
      await storage.getSignedUrl('exports/a.zip', 60, {
        downloadAs: 'attachment; filename="a.zip"',
      }),
    );
    expect(link.dl).toBe('attachment; filename="a.zip"');
    expect(storage.verify(link)).toBe(true);
    expect(storage.verify({ ...link, key: 'exports/b.zip' })).toBe(false);
    expect(storage.verify({ ...link, exp: String(Number(link.exp) + 1) })).toBe(false);
    expect(storage.verify({ ...link, dl: 'inline' })).toBe(false);
    expect(storage.verify({ key: link.key, exp: link.exp, sig: link.sig })).toBe(false);
    expect(storage.verify({ ...link, sig: `${link.sig}x` })).toBe(false);
    expect(storage.verify({ ...link, exp: 'soon' })).toBe(false);
    now += 60_000;
    expect(storage.verify(link)).toBe(true);
    now += 1_000;
    expect(storage.verify(link)).toBe(false);
  });

  it('a link signed with another secret is refused', async () => {
    const other = new DiskStorage(
      { STORAGE_DIR: dir, STORAGE_URL_SECRET: `${SECRET}-other`, API_ORIGIN: 'https://x' },
      () => now,
    );
    expect(storage.verify(linkParts(await other.getSignedUrl('docs/a.pdf', 60)))).toBe(false);
  });

  it('stores bytes and type, copies, deletes; leaves nothing in .tmp', async () => {
    await storage.put({
      bucket: 'private',
      key: 'posts/a.webp',
      body: Buffer.from('IMAGE'),
      contentType: 'image/webp',
    });
    await storage.copy(
      { bucket: 'private', key: 'posts/a.webp' },
      { bucket: 'private', key: 'evidence/a.webp' },
    );
    const copied = await storage.open('private', 'evidence/a.webp');
    expect(copied).toMatchObject({
      size: 5,
      contentType: 'image/webp',
      cacheControl: 'private, no-store',
    });
    expect(await text(copied!.stream)).toBe('IMAGE');

    await storage.delete({ bucket: 'private', key: 'posts/a.webp' });
    expect(await storage.getStream({ bucket: 'private', key: 'posts/a.webp' })).toBeNull();
    await expect(
      storage.delete({ bucket: 'private', key: 'posts/a.webp' }),
    ).resolves.toBeUndefined();
    await expect(
      storage.copy(
        { bucket: 'private', key: 'posts/a.webp' },
        { bucket: 'public', key: 'x/a.webp' },
      ),
    ).rejects.toThrow();
    expect(await readdir(join(dir, '.tmp'))).toEqual([]);
  });

  it('public and private are separate folders', async () => {
    await storage.put({
      bucket: 'public',
      key: 'avatars/a.webp',
      body: Buffer.from('A'),
      contentType: 'image/webp',
    });
    expect(await storage.open('private', 'avatars/a.webp')).toBeNull();
    const file = await storage.open('public', 'avatars/a.webp');
    expect(file?.cacheControl).toBe('public, max-age=31536000, immutable');
    (file?.stream as Readable | undefined)?.destroy();
  });

  it('putFile copies a local file without reading it into memory first', async () => {
    const source = join(dir, 'source.zip');
    await writeFile(source, 'ZIPDATA');
    await storage.putFile({
      bucket: 'private',
      key: 'exports/a.zip',
      path: source,
      contentType: 'application/zip',
    });
    expect(await text(await storage.getStream({ bucket: 'private', key: 'exports/a.zip' }))).toBe(
      'ZIPDATA',
    );
  });

  it('a file whose metadata is missing is served as application/octet-stream', async () => {
    await storage.put({
      bucket: 'public',
      key: 'avatars/b.webp',
      body: Buffer.from('B'),
      contentType: 'image/webp',
    });
    await rm(join(dir, '.meta', 'public', 'avatars', 'b.webp.json'));
    const file = await storage.open('public', 'avatars/b.webp');
    expect(file?.contentType).toBe('application/octet-stream');
    (file?.stream as Readable | undefined)?.destroy();
  });
});
