import type { Config } from '../../config/env.js';
import type { LocalFiles, Storage } from '../application/ports.js';

import { DiskStorage } from './storage.disk.js';

// Uploaded files on the server's disk (PP1.14-Y1, D-646; the only adapter since Y11, D-684),
// served by the API's /files routes.
export function createStorage(config: Config): { storage: Storage; localFiles: LocalFiles } {
  const { STORAGE_DIR, STORAGE_URL_SECRET, API_ORIGIN } = config;
  const disk = new DiskStorage({ STORAGE_DIR, STORAGE_URL_SECRET, API_ORIGIN });
  return { storage: disk, localFiles: disk };
}
