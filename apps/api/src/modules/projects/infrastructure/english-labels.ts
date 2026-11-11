import { createRequire } from 'node:module';

import type { LabelLookup } from '../application/ports.js';

// English vocabulary labels for link previews (PP1.6-S08, D-305 A-9): scrapers get one language,
// read from the shared English vocabulary file. An unknown code falls back to the code itself.

const vocab = createRequire(import.meta.url)('@ayoungvest/shared/locales/en/vocab.json') as Record<
  string,
  Record<string, string> | undefined
>;

export const englishLabels: LabelLookup = (group, code) => vocab[group]?.[code] ?? code;
