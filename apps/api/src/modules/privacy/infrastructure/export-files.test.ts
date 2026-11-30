import { describe, expect, it } from 'vitest';

import { readme, toCsv } from './export-files.js';

// The export's CSV and README (PP1.12-S04a, PRF-09).

describe('export CSV', () => {
  it('quotes per RFC 4180, keeps empty cells, and defuses spreadsheet formulas', () => {
    const csv = toCsv([
      { name: 'Abebe, K.', note: 'He said "hi"\nthen left', count: 3, ok: true },
      { name: '=HYPERLINK("x")', note: null, count: 0, ok: false },
      { name: '-1+2', extra: '@me' },
    ]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.slice(1).split('\r\n')).toEqual([
      'name,note,count,ok,extra',
      '"Abebe, K.","He said ""hi""\nthen left",3,true,',
      `"'=HYPERLINK(""x"")",,0,false,`,
      "'-1+2,,,,'@me",
      '',
    ]);
  });

  it('the README lists the files and says how other people appear', () => {
    const text = readme({ generatedAt: '2026-12-02 10:00', files: ['data.json', 'csv/posts.csv'] });
    expect(text).toContain('Prepared on 2026-12-02 10:00 (UTC)');
    expect(text).toContain('  csv/posts.csv');
    expect(text).toContain('never with their email');
  });
});
