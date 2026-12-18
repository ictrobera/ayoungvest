import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { buildTestApp } from './app.js';

// A test app on STORAGE_DRIVER=disk (PP1.14-Y1), listening on a free port so the links it hands
// out (API_ORIGIN/api/v1/files/...) can be fetched like R2's. Files go to a fresh temp folder.
export const DISK_TEST_SECRET = 'disk-storage-test-secret-0123456789';

export async function buildDiskTestApp(overrides: Parameters<typeof buildTestApp>[0] = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'av-files-'));
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const built = buildTestApp({
    ...overrides,
    config: {
      ...overrides.config,
      STORAGE_DRIVER: 'disk',
      STORAGE_DIR: dir,
      STORAGE_URL_SECRET: DISK_TEST_SECRET,
      API_ORIGIN: `http://127.0.0.1:${port}`,
    },
  });
  server.on('request', built.app);
  return {
    ...built,
    dir,
    async close() {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await built.container.lifecycle.shutdown();
      await rm(dir, { recursive: true, force: true });
    },
  };
}
