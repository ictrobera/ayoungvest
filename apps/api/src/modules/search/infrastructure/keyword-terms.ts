import { normalizeSearchText } from '@ayoungvest/shared';

// The query's words and pg_trgm's trigrams of them, shared by the MySQL keyword matching
// (keyword.mysql.ts, PP1.14-Y3, D-656) and the PostgreSQL one (keyword.pg.ts, PP1.14-Y8, D-678):
// neither database has pg_trgm where AyoungVest runs (Yegara's PostgreSQL has no contrib
// package), so both count the trigrams themselves.

/** Joiners kept inside a word by normalizeSearchText; split here, in the text and the query. */
export const JOINER = /[-.'’]/gu;
/** The same joiners as one string, for SQL's translate(). */
export const JOINER_CHARS = "-.'’";

/** pg_trgm's word_similarity threshold (`<%`): the share of trigrams a typo match needs. */
export const TYPO_THRESHOLD = 0.6;

/** Query words: letters, marks and digits only, split at joiners as the text is. */
export const wordsOf = (q: string): string[] =>
  normalizeSearchText(q)
    .replace(JOINER, ' ')
    .split(' ')
    .map((word) => word.replace(/[^\p{L}\p{M}\p{N}]/gu, ''))
    .filter(Boolean);

/** pg_trgm's trigrams of a word padded with two spaces before and one after, as text pieces. */
export function trigramPieces(word: string): string[] {
  const chars = [...word];
  const pieces = [` ${chars[0]}`];
  const padded = [' ', ...chars, ' '];
  for (let i = 0; i + 3 <= padded.length; i++) pieces.push(padded.slice(i, i + 3).join(''));
  return pieces;
}

/** The distinct trigram pieces of all the query's words. */
export const queryPieces = (words: readonly string[]): string[] => [
  ...new Set(words.flatMap(trigramPieces)),
];
