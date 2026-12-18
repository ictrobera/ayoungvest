import { describe, expect, it } from 'vitest';

import { Prisma } from '../../../generated/prisma/client.js';

import { typoSqlPg } from './keyword.pg.js';

// PP1.14-Y8 (D-678): typo matching on PostgreSQL without pg_trgm, every value a parameter.
describe('typoSqlPg', () => {
  const column = Prisma.sql`d.member_text`;

  it("counts pg_trgm's padded trigrams of the normalized query, as parameters", () => {
    const sql = typoSqlPg('Abe', column)!;
    // Each piece is looked up in the text with joiners turned into spaces, then the count.
    const lookup = (piece: string) => ["-.'’", '    ', piece];
    expect(sql.similarity.values).toEqual([...[' a', ' ab', 'abe', 'be '].flatMap(lookup), 4]);
    expect(sql.similarity.sql).toContain('strpos(');
    expect(sql.similarity.sql).not.toMatch(/word_similarity|<%/);
    expect(sql.close.values.at(-1)).toBe(0.6);
  });

  it('Ethiopic and joiners: words split as the text is', () => {
    const pieces = (q: string) =>
      typoSqlPg(q, column)!.similarity.values.filter(
        (v): v is string => typeof v === 'string' && v !== "-.'’" && v.trim() !== '',
      );
    expect(pieces('ሀና')).toEqual([' ሀ', ' ሀና', 'ሀና ']);
    expect(pieces('e-co')).toEqual([' e', ' e ', ' c', ' co', 'co ']);
  });

  it('no word, no typo match', () => {
    expect(typoSqlPg(' - . ', column)).toBeNull();
  });
});
