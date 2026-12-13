import { normalizeSearchText } from '@ayoungvest/shared';

import { Prisma } from '../../../generated/prisma/client.js';

// Keyword matching on MySQL (PP1.14-Y3, D-656), shared by people, project and Hub search. Every
// value is a bound parameter. It matches what PostgreSQL does with `'word':*` and pg_trgm:
// - The text is stored as its words split at joiners (- . ' ’), one space apart, with a space at
//   both ends (`storedText`), so a word start is ` w` and a word end `w `.
// - Word match: every query word is the start of a word in the text (`ሀ` finds `ሀና`).
// - Typo match: at least 60% of the query's trigrams, padded as pg_trgm pads words, are in the
//   text (pg_trgm's word_similarity threshold; there they must also lie in one stretch of text).
// - Rank: MATCH … AGAINST in boolean mode on the FULLTEXT ngram index, the tf-idf score that
//   stands in for ts_rank.
// Comparisons are binary on text and query both put through normalizeSearchText (lowercase, NFKC;
// the Hub's text isn't normalized before), so they are exact (accents count, as with
// PostgreSQL's `simple`) and need no collation work.

const JOINER = /[-.'’]/gu;
const TYPO_THRESHOLD = 0.6;

/** The form `search_documents` keeps on MySQL; empty stays empty. */
export function storedText(text: string): string {
  const words = normalizeSearchText(text).replace(JOINER, ' ').split(' ').filter(Boolean);
  return words.length > 0 ? ` ${words.join(' ')} ` : '';
}

/** Query words: letters, marks and digits only, split at joiners as the text is. */
const wordsOf = (q: string) =>
  normalizeSearchText(q)
    .replace(JOINER, ' ')
    .split(' ')
    .map((word) => word.replace(/[^\p{L}\p{M}\p{N}]/gu, ''))
    .filter(Boolean);

/** pg_trgm's trigrams of a word padded with two spaces before and one after, as text pieces. */
function trigramPieces(word: string): string[] {
  const chars = [...word];
  const pieces = [` ${chars[0]}`];
  const padded = [' ', ...chars, ' '];
  for (let i = 0; i + 3 <= padded.length; i++) pieces.push(padded.slice(i, i + 3).join(''));
  return pieces;
}

export type KeywordSql = {
  /** True when every query word starts a word of the text. */
  word: Prisma.Sql;
  /** Share of the query's trigrams found in the text, 0 to 1. */
  similarity: Prisma.Sql;
  /** True for a word match or a close typo match. */
  matches: Prisma.Sql;
  /** MATCH … AGAINST score (0 or more), for ordering word matches. */
  score: Prisma.Sql;
  /**
   * Project and Hub relevance, as ts_rank + word_similarity there: the share of trigrams found,
   * plus up to 0.1 (ts_rank's usual range) for a word match by its score.
   */
  relevance: Prisma.Sql;
};

/** The SQL for a keyword on a text column; null when the query has no word to match. */
export function keywordSql(q: string, column: Prisma.Sql): KeywordSql | null {
  const words = wordsOf(q);
  if (words.length === 0) return null;
  const text = Prisma.sql`CAST(${column} AS BINARY)`;
  const has = (piece: string) => Prisma.sql`(LOCATE(${piece}, ${text}) > 0)`;
  const word = Prisma.join(
    words.map((w) => has(` ${w}`)),
    ' AND ',
  );
  const pieces = [...new Set(words.flatMap(trigramPieces))];
  const similarity = Prisma.sql`((${Prisma.join(pieces.map(has), ' + ')}) / ${pieces.length})`;
  // Two-letter ngrams: a one-letter word is a prefix search, longer words are phrases.
  const against = words.map((w) => ([...w].length === 1 ? `+${w}*` : `+"${w}"`)).join(' ');
  const score = Prisma.sql`MATCH(${column}) AGAINST (${against} IN BOOLEAN MODE)`;
  return {
    word: Prisma.sql`(${word})`,
    similarity,
    matches: Prisma.sql`((${word}) OR ${similarity} >= ${TYPO_THRESHOLD})`,
    score,
    relevance: Prisma.sql`${similarity} + CASE WHEN (${word}) THEN 0.1 * ${score} / (1 + ${score}) ELSE 0 END`,
  };
}

/** `column IN (…)`, or FALSE for an empty list (MySQL has no `= ANY(array)`). */
export const inList = (column: Prisma.Sql, values: readonly string[]): Prisma.Sql =>
  values.length > 0 ? Prisma.sql`${column} IN (${Prisma.join(values)})` : Prisma.sql`FALSE`;
