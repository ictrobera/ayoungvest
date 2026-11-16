import { createRequire } from 'node:module';

import type { Labels } from '../application/documents.js';

// English vocabulary labels for the search index (PP1.9-S01): "agritech" is found as
// "Agriculture and agritech". The index is built in one language; an unknown code stays a code.

const vocab = createRequire(import.meta.url)('@ayoungvest/shared/locales/en/vocab.json') as Record<
  string,
  Record<string, string> | undefined
>;

export const englishLabels: Labels = (group, code) => vocab[group]?.[code] ?? code;
