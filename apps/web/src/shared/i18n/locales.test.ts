import { describe, expect, it } from 'vitest';

// Every literal `t('ns:key')` used in apps/web/src exists in the English locale files
// (PM0.3-S03). Dynamic keys (template strings) are checked in their feature tests.

const LOCALES = import.meta.glob<Record<string, unknown>>(
  '../../../../../packages/shared/locales/en/*.json',
  { eager: true, import: 'default' },
);
const SOURCES = import.meta.glob<string>(['../../**/*.{ts,tsx}', '!../../**/*.test.{ts,tsx}'], {
  eager: true,
  query: '?raw',
  import: 'default',
});

const namespaces = Object.fromEntries(
  Object.entries(LOCALES).map(([path, json]) => [path.match(/([^/]+)\.json$/)![1]!, json]),
);

const has = (ns: string, key: string): boolean => {
  let node: unknown = namespaces[ns];
  for (const part of key.split('.')) {
    if (typeof node !== 'object' || node === null) return false;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === 'string';
};

describe('translation keys', () => {
  it('every literal t() key in src exists in en', () => {
    const missing: string[] = [];
    for (const [file, source] of Object.entries(SOURCES)) {
      for (const [, key] of source.matchAll(/\bt\(\s*'([a-z]+:[A-Za-z0-9_.]+)'/g)) {
        const [ns, path] = key!.split(':') as [string, string];
        // A plural key (t(key, { count })) exists as key_one and key_other (PP1.3-S06 fix).
        const plural = has(ns, `${path}_one`) && has(ns, `${path}_other`);
        if (!has(ns, path) && !plural) missing.push(`${file}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('finds the keys it should (guards the scan)', () => {
    const all = Object.values(SOURCES).join('\n');
    expect(all).toContain("t('common:language.label')");
  });
});
