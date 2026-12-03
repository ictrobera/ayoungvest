import { describe, expect, it } from 'vitest';

import { S3Storage } from './storage.s3.js';

const storage = new S3Storage({
  S3_ENDPOINT: 'http://localhost:9000',
  S3_REGION: 'us-east-1',
  S3_ACCESS_KEY_ID: 'test-key',
  S3_SECRET_ACCESS_KEY: 'test-secret',
  S3_BUCKET_PUBLIC: 'av-public',
  S3_BUCKET_PRIVATE: 'av-private',
  S3_FORCE_PATH_STYLE: true,
  S3_PUBLIC_BASE_URL: 'https://media.example.com',
});

describe('S3Storage validation (no network)', () => {
  it.each([
    '../x',
    'a b/c',
    'noprefix',
    'avatars/../x',
    '/avatars/x.png',
    'Avatars/x.png',
    'a/b/c',
  ])('rejects the key %j before any request', async (key) => {
    expect(() => storage.publicUrl(key)).toThrow(RangeError);
    await expect(storage.getSignedUrl(key, 60)).rejects.toThrow(RangeError);
    await expect(
      storage.put({ bucket: 'public', key, body: Buffer.from('x'), contentType: 'text/plain' }),
    ).rejects.toThrow(RangeError);
    await expect(storage.delete({ bucket: 'public', key })).rejects.toThrow(RangeError);
  });

  it.each([0, 3_601, 1.5, -1])('rejects a signed-URL TTL of %s seconds', async (ttl) => {
    await expect(storage.getSignedUrl('docs/a.pdf', ttl)).rejects.toThrow(RangeError);
  });

  it('builds the public URL from S3_PUBLIC_BASE_URL', () => {
    expect(storage.publicUrl('avatars/0192-abc_1.webp')).toBe(
      'https://media.example.com/avatars/0192-abc_1.webp',
    );
  });

  it('signs a private GET URL for 1–3,600 seconds', async () => {
    const url = new URL(await storage.getSignedUrl('docs/a.pdf', 3_600));
    expect(url.pathname).toBe('/av-private/docs/a.pdf');
    expect(url.searchParams.get('X-Amz-Expires')).toBe('3600');
  });

  it('asks for no checksums R2 may not support (D-239 review, D-592)', async () => {
    const url = new URL(await storage.getSignedUrl('docs/a.pdf', 60));
    const names = [...url.searchParams.keys()].map((k) => k.toLowerCase());
    expect(names.filter((k) => k.includes('checksum'))).toEqual([]);
  });
});

describe('S3Storage with placeholder settings (D-189)', () => {
  const placeholder = new S3Storage({
    S3_ENDPOINT: 'https://preview-placeholder.invalid',
    S3_REGION: 'preview-placeholder',
    S3_ACCESS_KEY_ID: 'preview-placeholder',
    S3_SECRET_ACCESS_KEY: 'preview-placeholder',
    S3_BUCKET_PUBLIC: 'preview-placeholder',
    S3_BUCKET_PRIVATE: 'preview-placeholder',
    S3_FORCE_PATH_STYLE: true,
    S3_PUBLIC_BASE_URL: 'https://preview-placeholder.invalid/public',
  });

  it('fails every operation with "storage not configured" instead of pretending', async () => {
    const body = {
      bucket: 'public' as const,
      key: 'avatars/a.png',
      body: Buffer.from('x'),
      contentType: 'image/png',
    };
    await expect(placeholder.put(body)).rejects.toThrow('storage not configured');
    await expect(placeholder.delete({ bucket: 'public', key: 'avatars/a.png' })).rejects.toThrow(
      'storage not configured',
    );
    await expect(placeholder.getSignedUrl('docs/a.pdf', 60)).rejects.toThrow(
      'storage not configured',
    );
    expect(() => placeholder.publicUrl('avatars/a.png')).toThrow('storage not configured');
  });
});
