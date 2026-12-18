import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';

import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

import type { Config } from '../../config/env.js';
import { isPlaceholderValue } from '../../config/preview.js';
import type { BucketKind, Storage } from '../application/ports.js';

import {
  assertValidKey,
  assertValidTtl,
  cacheControlFor,
  encodeKey,
  StorageNotConfiguredError,
} from './storage.common.js';

// S3-compatible object storage (PM0.2-S09, plan M0.2 T8): RustFS locally (D-150), Cloudflare R2
// when hosted. Uses only the standard S3 API.

type S3Var =
  | 'S3_ENDPOINT'
  | 'S3_REGION'
  | 'S3_ACCESS_KEY_ID'
  | 'S3_SECRET_ACCESS_KEY'
  | 'S3_BUCKET_PUBLIC'
  | 'S3_BUCKET_PRIVATE'
  | 'S3_FORCE_PATH_STYLE'
  | 'S3_PUBLIC_BASE_URL';
/** Config validation requires every one of these when STORAGE_DRIVER=s3 (PP1.14-Y1). */
export type S3StorageConfig = { readonly [K in S3Var]-?: NonNullable<Config[K]> };

export class S3Storage implements Storage {
  private readonly client: S3Client;
  private readonly configured: boolean;

  constructor(private readonly config: S3StorageConfig) {
    this.configured = ![
      config.S3_ENDPOINT,
      config.S3_ACCESS_KEY_ID,
      config.S3_SECRET_ACCESS_KEY,
      config.S3_BUCKET_PUBLIC,
      config.S3_BUCKET_PRIVATE,
      config.S3_PUBLIC_BASE_URL,
    ].some(isPlaceholderValue);
    this.client = new S3Client({
      endpoint: config.S3_ENDPOINT,
      region: config.S3_REGION,
      forcePathStyle: config.S3_FORCE_PATH_STYLE,
      // The SDK's newer default (since 3.729) adds CRC32 checksums to every request; R2 supports
      // them only in part and Cloudflare's SDK guidance turns them off. Checksums only where an
      // operation requires one (D-239 review, PP1.14-S00b, D-592).
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
      credentials: {
        accessKeyId: config.S3_ACCESS_KEY_ID,
        secretAccessKey: config.S3_SECRET_ACCESS_KEY,
      },
    });
  }

  async put(input: {
    bucket: BucketKind;
    key: string;
    body: Buffer | Uint8Array;
    contentType: string;
  }): Promise<void> {
    assertValidKey(input.key);
    this.assertConfigured();
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket(input.bucket),
        Key: input.key,
        Body: input.body,
        ContentType: input.contentType,
        CacheControl: cacheControlFor(input.bucket),
      }),
    );
  }

  async putFile(input: {
    bucket: BucketKind;
    key: string;
    path: string;
    contentType: string;
  }): Promise<void> {
    assertValidKey(input.key);
    this.assertConfigured();
    const { size } = await stat(input.path);
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket(input.bucket),
        Key: input.key,
        Body: createReadStream(input.path),
        ContentLength: size,
        ContentType: input.contentType,
        CacheControl: cacheControlFor(input.bucket),
      }),
    );
  }

  async getStream(input: {
    bucket: BucketKind;
    key: string;
  }): Promise<AsyncIterable<Uint8Array> | null> {
    assertValidKey(input.key);
    this.assertConfigured();
    try {
      const res = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket(input.bucket), Key: input.key }),
      );
      return (res.Body as AsyncIterable<Uint8Array> | undefined) ?? null;
    } catch (error) {
      const e = error as { name?: string; $metadata?: { httpStatusCode?: number } };
      if (e.name === 'NoSuchKey' || e.$metadata?.httpStatusCode === 404) return null;
      throw error;
    }
  }

  async delete(input: { bucket: BucketKind; key: string }): Promise<void> {
    assertValidKey(input.key);
    this.assertConfigured();
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.bucket(input.bucket), Key: input.key }),
    );
  }

  async copy(
    from: { bucket: BucketKind; key: string },
    to: { bucket: BucketKind; key: string },
  ): Promise<void> {
    assertValidKey(from.key);
    assertValidKey(to.key);
    this.assertConfigured();
    await this.client.send(
      new CopyObjectCommand({
        Bucket: this.bucket(to.bucket),
        Key: to.key,
        CopySource: encodeURI(`${this.bucket(from.bucket)}/${from.key}`),
      }),
    );
  }

  async getSignedUrl(
    key: string,
    ttlSeconds: number,
    options: { downloadAs?: string } = {},
  ): Promise<string> {
    assertValidKey(key);
    assertValidTtl(ttlSeconds);
    this.assertConfigured();
    return getSignedUrl(
      this.client,
      new GetObjectCommand({
        Bucket: this.config.S3_BUCKET_PRIVATE,
        Key: key,
        ...(options.downloadAs ? { ResponseContentDisposition: options.downloadAs } : {}),
      }),
      { expiresIn: ttlSeconds },
    );
  }

  publicUrl(key: string): string {
    assertValidKey(key);
    this.assertConfigured();
    return `${this.config.S3_PUBLIC_BASE_URL}/${encodeKey(key)}`;
  }

  private assertConfigured(): void {
    if (!this.configured) throw new StorageNotConfiguredError();
  }

  private bucket(kind: BucketKind): string {
    return kind === 'public' ? this.config.S3_BUCKET_PUBLIC : this.config.S3_BUCKET_PRIVATE;
  }
}
