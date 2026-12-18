import type { Config } from '../../config/env.js';
import type { LocalFiles, Storage } from '../application/ports.js';

import { DiskStorage } from './storage.disk.js';
import { S3Storage, type S3StorageConfig } from './storage.s3.js';

// Picks the storage adapter from STORAGE_DRIVER (PP1.14-Y1, D-646). Config validation guarantees
// the variables each driver needs; the checks here keep the types honest.
export function createStorage(config: Config): { storage: Storage; localFiles: LocalFiles | null } {
  if (config.STORAGE_DRIVER === 'disk') {
    const { STORAGE_DIR, STORAGE_URL_SECRET, API_ORIGIN } = config;
    if (!STORAGE_DIR || !STORAGE_URL_SECRET) throw new Error('disk storage settings missing');
    const disk = new DiskStorage({ STORAGE_DIR, STORAGE_URL_SECRET, API_ORIGIN });
    return { storage: disk, localFiles: disk };
  }
  return { storage: new S3Storage(s3Settings(config)), localFiles: null };
}

function s3Settings(config: Config): S3StorageConfig {
  const settings = {
    S3_ENDPOINT: config.S3_ENDPOINT,
    S3_REGION: config.S3_REGION,
    S3_ACCESS_KEY_ID: config.S3_ACCESS_KEY_ID,
    S3_SECRET_ACCESS_KEY: config.S3_SECRET_ACCESS_KEY,
    S3_BUCKET_PUBLIC: config.S3_BUCKET_PUBLIC,
    S3_BUCKET_PRIVATE: config.S3_BUCKET_PRIVATE,
    S3_FORCE_PATH_STYLE: config.S3_FORCE_PATH_STYLE,
    S3_PUBLIC_BASE_URL: config.S3_PUBLIC_BASE_URL,
  };
  for (const [name, value] of Object.entries(settings)) {
    if (value === undefined) throw new Error(`${name} missing`);
  }
  return settings as S3StorageConfig;
}
