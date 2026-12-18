import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { WebDist } from '../application/ports.js';

// The web app's built files on the same server (PP1.14-Y5, D-666). Read on each request: the
// release swaps the folder, and index.html is a few kilobytes.

/** Written by the web build from `apps/web/edge/security-headers.ts`, next to index.html. */
export const WEB_HEADERS_FILE = 'web-headers.json';

export function webDist(dir: string): WebDist {
  const read = (name: string) => readFile(join(dir, name), 'utf8').catch(() => null);
  return {
    index: () => read('index.html'),
    async headers() {
      const text = await read(WEB_HEADERS_FILE);
      if (text === null) return null;
      try {
        const value: unknown = JSON.parse(text);
        if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
        const entries = Object.entries(value);
        return entries.every(([, v]) => typeof v === 'string')
          ? (Object.fromEntries(entries) as Record<string, string>)
          : null;
      } catch {
        return null;
      }
    },
  };
}
