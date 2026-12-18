import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { copyFile, mkdir, open, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import type { BucketKind, LocalFile, LocalFiles, Storage } from '../application/ports.js';

import { assertValidKey, assertValidTtl, cacheControlFor, encodeKey } from './storage.common.js';

// Files on the server's own disk (PP1.14-Y1, D-646): Yegara shared hosting has no object
// storage. The same contract as S3Storage: public files at a stable URL, private files only through
// a signed link that expires (an HMAC of bucket, key, expiry and download name), both served by the
// API's /files routes (modules/files). Layout under STORAGE_DIR, which must sit outside the web root:
//   public/<prefix>/<name>, private/<prefix>/<name>   the bytes
//   .meta/<bucket>/<prefix>/<name>.json               { contentType }
//   .tmp/                                             writes in progress (renamed into place)
// Prefixes are lowercase letters, digits and dashes, so they never clash with `.meta` or `.tmp`.

export type DiskStorageConfig = {
  readonly STORAGE_DIR: string;
  readonly STORAGE_URL_SECRET: string;
  readonly API_ORIGIN: string;
};

const DEFAULT_TYPE = 'application/octet-stream';
/** No shared caching for private files, as with S3's signed links (PERF-04). */
const PRIVATE_CACHE = 'private, no-store';

export class DiskStorage implements Storage, LocalFiles {
  private readonly root: string;
  private readonly filesBase: string;

  constructor(
    private readonly config: DiskStorageConfig,
    /** Real time, as S3 signatures use: the app's clock can be fake in tests. */
    private readonly now: () => number = Date.now,
  ) {
    this.root = config.STORAGE_DIR;
    this.filesBase = `${config.API_ORIGIN.replace(/\/+$/, '')}/api/v1/files`; // modules/files
  }

  async put(input: {
    bucket: BucketKind;
    key: string;
    body: Buffer | Uint8Array;
    contentType: string;
  }): Promise<void> {
    assertValidKey(input.key);
    await this.place(input.bucket, input.key, input.contentType, (tmp) =>
      writeFile(tmp, input.body, { flag: 'wx' }),
    );
  }

  async putFile(input: {
    bucket: BucketKind;
    key: string;
    path: string;
    contentType: string;
  }): Promise<void> {
    assertValidKey(input.key);
    await this.place(input.bucket, input.key, input.contentType, (tmp) =>
      copyFile(input.path, tmp),
    );
  }

  async getStream(input: {
    bucket: BucketKind;
    key: string;
  }): Promise<AsyncIterable<Uint8Array> | null> {
    assertValidKey(input.key);
    return (await this.openFile(input.bucket, input.key))?.stream ?? null;
  }

  async delete(input: { bucket: BucketKind; key: string }): Promise<void> {
    assertValidKey(input.key);
    // The bytes first: a file without its metadata is served as octet-stream, never the reverse.
    await rm(this.dataPath(input.bucket, input.key), { force: true });
    await rm(this.metaPath(input.bucket, input.key), { force: true });
  }

  async copy(
    from: { bucket: BucketKind; key: string },
    to: { bucket: BucketKind; key: string },
  ): Promise<void> {
    assertValidKey(from.key);
    assertValidKey(to.key);
    const contentType = await this.contentTypeOf(from.bucket, from.key);
    // A missing source throws ENOENT, as S3's CopyObject fails with NoSuchKey.
    await this.place(to.bucket, to.key, contentType, (tmp) =>
      copyFile(this.dataPath(from.bucket, from.key), tmp),
    );
  }

  async getSignedUrl(
    key: string,
    ttlSeconds: number,
    options: { downloadAs?: string } = {},
  ): Promise<string> {
    assertValidKey(key);
    assertValidTtl(ttlSeconds);
    const exp = String(Math.floor(this.now() / 1000) + ttlSeconds);
    const dl = options.downloadAs;
    const query = new URLSearchParams({ exp, ...(dl ? { dl } : {}), sig: this.sign(key, exp, dl) });
    return `${this.filesBase}/private/${encodeKey(key)}?${query.toString()}`;
  }

  publicUrl(key: string): string {
    assertValidKey(key);
    return `${this.filesBase}/public/${encodeKey(key)}`;
  }

  verify(link: { key: string; exp: string; dl?: string; sig: string }): boolean {
    if (!/^\d{1,12}$/.test(link.exp)) return false;
    if (Number(link.exp) * 1000 < this.now()) return false;
    const expected = Buffer.from(this.sign(link.key, link.exp, link.dl));
    const given = Buffer.from(link.sig);
    return given.length === expected.length && timingSafeEqual(given, expected);
  }

  async open(bucket: BucketKind, key: string): Promise<LocalFile | null> {
    try {
      assertValidKey(key);
    } catch {
      return null;
    }
    return this.openFile(bucket, key);
  }

  private async openFile(bucket: BucketKind, key: string): Promise<LocalFile | null> {
    let handle;
    try {
      handle = await open(this.dataPath(bucket, key), 'r');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
    try {
      const { size } = await handle.stat();
      const contentType = await this.contentTypeOf(bucket, key);
      return {
        stream: handle.createReadStream(), // closes the handle when done
        size,
        contentType,
        cacheControl: cacheControlFor(bucket) ?? PRIVATE_CACHE,
      };
    } catch (error) {
      await handle.close();
      throw error;
    }
  }

  /** Writes into .tmp, then renames into place, so a reader never sees half a file. */
  private async place(
    bucket: BucketKind,
    key: string,
    contentType: string,
    write: (tmp: string) => Promise<void>,
  ): Promise<void> {
    const tmpDir = join(this.root, '.tmp');
    await mkdir(tmpDir, { recursive: true });
    const dataTmp = join(tmpDir, randomUUID());
    const metaTmp = join(tmpDir, `${randomUUID()}.json`);
    try {
      await write(dataTmp);
      await writeFile(metaTmp, JSON.stringify({ contentType }), { flag: 'wx' });
      const data = this.dataPath(bucket, key);
      const meta = this.metaPath(bucket, key);
      await mkdir(dirname(data), { recursive: true });
      await mkdir(dirname(meta), { recursive: true });
      await rename(metaTmp, meta);
      await rename(dataTmp, data);
    } finally {
      await rm(dataTmp, { force: true });
      await rm(metaTmp, { force: true });
    }
  }

  private async contentTypeOf(bucket: BucketKind, key: string): Promise<string> {
    try {
      const meta = JSON.parse(await readFile(this.metaPath(bucket, key), 'utf8')) as {
        contentType?: unknown;
      };
      return typeof meta.contentType === 'string' && meta.contentType
        ? meta.contentType
        : DEFAULT_TYPE;
    } catch {
      return DEFAULT_TYPE;
    }
  }

  private sign(key: string, exp: string, dl: string | undefined): string {
    return createHmac('sha256', this.config.STORAGE_URL_SECRET)
      .update(`private\n${key}\n${exp}\n${dl ?? ''}`)
      .digest('base64url');
  }

  private dataPath(bucket: BucketKind, key: string): string {
    return join(this.root, bucket, ...key.split('/'));
  }

  private metaPath(bucket: BucketKind, key: string): string {
    const [prefix, name] = key.split('/') as [string, string];
    return join(this.root, '.meta', bucket, prefix, `${name}.json`);
  }
}
