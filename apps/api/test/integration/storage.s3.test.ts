import { randomUUID } from 'node:crypto';

import { afterAll, describe, expect, it } from 'vitest';

import { buildTestApp } from '../helpers/app.js';

// What only the S3 adapter needs on top of the shared contract (storage.contract.test.ts,
// PP1.14-Y1): the private bucket refuses anonymous reads at its own endpoint (PM0.2-S09, D-150).

const { container } = buildTestApp();
const { storage, config } = container;
const key = `test-${randomUUID().slice(0, 8)}/secret.json`;

afterAll(async () => {
  await storage.delete({ bucket: 'private', key });
  await container.lifecycle.shutdown();
});

describe('S3Storage (real RustFS)', () => {
  it('denies anonymous access to a private object at the bucket endpoint', async () => {
    await storage.put({
      bucket: 'private',
      key,
      body: Buffer.from('{"a":1}'),
      contentType: 'application/json',
    });
    const plain = `${config.S3_ENDPOINT}/${config.S3_BUCKET_PRIVATE}/${key}`;
    expect((await fetch(plain)).status).toBe(403);
    expect((await fetch(await storage.getSignedUrl(key, 60))).status).toBe(200);
  });
});
