import { describe, expect, it } from 'vitest';

import { Prisma } from '../../../generated/prisma/client.js';

import { inList, keywordSql, storedText } from './keyword.mysql.js';

// PP1.14-Y3 (D-656): the MySQL keyword matching's text form and parameters.
describe('storedText', () => {
  it('splits at joiners, lowercases and pads with a space at both ends', () => {
    expect(storedText('E-commerce for St. Mary’s')).toBe(' e commerce for st mary s ');
    expect(storedText('ሀና ተስፋዬ')).toBe(' ሀና ተስፋዬ ');
    expect(storedText('')).toBe('');
  });
});

describe('keywordSql', () => {
  const column = Prisma.sql`d.member_text`;

  it('word starts, pg_trgm trigram pieces and the ngram query, all as parameters', () => {
    const sql = keywordSql('Abe', column)!;
    expect(sql.word.values).toEqual([' abe']);
    expect(sql.similarity.values).toEqual([' a', ' ab', 'abe', 'be ', 4]);
    expect(sql.score.values).toEqual(['+"abe"']);
    expect(sql.matches.sql).toContain('>= ?');
  });

  it('a one-letter word is a prefix in the ngram query; joiners split words', () => {
    expect(keywordSql('ሀ', column)!.score.values).toEqual(['+ሀ*']);
    expect(keywordSql('e-commerce', column)!.word.values).toEqual([' e', ' commerce']);
  });

  it('no word, no keyword', () => {
    expect(keywordSql(' - . ', column)).toBeNull();
  });
});

describe('inList', () => {
  it('FALSE for an empty list, IN with parameters otherwise', () => {
    expect(inList(Prisma.sql`t.code`, []).sql).toBe('FALSE');
    expect(inList(Prisma.sql`t.code`, ['a', 'b']).values).toEqual(['a', 'b']);
  });
});
