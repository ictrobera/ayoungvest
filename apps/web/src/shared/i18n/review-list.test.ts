import { describe, expect, it } from 'vitest';

import reviewList from '../../../../../docs/i18n/needs-human-review.md?raw';

// Every non-English string shipped in a locale file is listed for human review (D-194). Detected
// as: any string with non-ASCII letters (e.g. Ethiopic), any string in a non-English locale file,
// and the language endonyms in vocab:language.*.

const LOCALES = import.meta.glob<Record<string, unknown>>(
  [
    '../../../../../packages/shared/locales/*/*.json',
    '!../../../../../packages/shared/locales/en-XA/*.json',
  ],
  { eager: true, import: 'default' },
);

// Anything beyond printable ASCII, Latin letters and common typographic punctuation (– — … ‘ ’ “ ”).
const NON_LATIN = /[^\x20-\x7E\u00A0-\u024F\u2010-\u2027]/u;

function flatten(node: unknown, prefix = ''): [string, string][] {
  if (typeof node === 'string') return [[prefix, node]];
  if (typeof node !== 'object' || node === null) return [];
  return Object.entries(node).flatMap(([k, v]) => flatten(v, prefix ? `${prefix}.${k}` : k));
}

const nonEnglish: { key: string; text: string }[] = Object.entries(LOCALES).flatMap(
  ([path, json]) => {
    const [, lng, ns] = path.match(/locales\/([^/]+)\/([^/]+)\.json$/)!;
    return flatten(json)
      .filter(
        ([key, text]) =>
          lng !== 'en' ||
          NON_LATIN.test(text) ||
          (ns === 'vocab' && key.startsWith('language.') && key !== 'language.en'),
      )
      .map(([key, text]) => ({ key: `${ns}:${key}`, text }));
  },
);

describe('non-English strings review list (D-194)', () => {
  it('lists every non-English string with status "needs human review" or reviewed', () => {
    const unlisted = nonEnglish.filter(({ key, text }) => {
      const row = reviewList.split('\n').find((line) => line.includes(`\`${key}\``));
      return !row || !row.includes(text);
    });
    expect(unlisted).toEqual([]);
  });

  it('finds the endonyms (guards the detection)', () => {
    expect(nonEnglish.map((s) => s.key)).toEqual(
      expect.arrayContaining(['vocab:language.am', 'vocab:language.om']),
    );
  });
});
