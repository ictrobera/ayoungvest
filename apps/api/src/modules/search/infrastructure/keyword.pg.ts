import { Prisma } from '../../../generated/prisma/client.js';

import { JOINER_CHARS, queryPieces, TYPO_THRESHOLD, wordsOf } from './keyword-terms.js';

// Typo matching on PostgreSQL without pg_trgm (PP1.14-Y8, D-678): Yegara's PostgreSQL 13 has no
// contrib package, so `<%` and word_similarity() don't exist there. The same count the MySQL
// matching does (keyword.mysql.ts): the share of the query's trigrams, padded as pg_trgm pads
// words, found in the text. Word matches stay with the tsvector (`'word':*`), which is core.
// - The text is compared as stored (search-documents.pg.ts writes it through
//   normalizeSearchText), with joiners turned into spaces and a space at both ends, so a word
//   start is ` w` and a word end `w `. strpos() compares bytes, so no collation is involved.
// - pg_trgm also asks the trigrams to lie in one stretch of the text; this doesn't, so a few more
//   loose matches can pass the threshold (the same trade the MySQL form made).
// - No index serves it: a sequential scan of search_documents, fine at pilot size (D-678 records
//   the revisit trigger).

export type TypoSql = {
  /** Share of the query's trigrams found in the text, 0 to 1 (word_similarity's place). */
  similarity: Prisma.Sql;
  /** True when the share reaches pg_trgm's threshold (`q <% text`'s place). */
  close: Prisma.Sql;
};

/** The SQL for a typo match of `q` on a text column; null when the query has no word. */
export function typoSqlPg(q: string, column: Prisma.Sql): TypoSql | null {
  const words = wordsOf(q);
  if (words.length === 0) return null;
  const spaces = ' '.repeat([...JOINER_CHARS].length);
  const text = Prisma.sql`(' ' || translate(${column}, ${JOINER_CHARS}, ${spaces}) || ' ')`;
  const pieces = queryPieces(words);
  const found = Prisma.join(
    pieces.map((piece) => Prisma.sql`(strpos(${text}, ${piece}) > 0)::int`),
    ' + ',
  );
  const similarity = Prisma.sql`((${found})::float8 / ${pieces.length}::float8)`;
  return { similarity, close: Prisma.sql`(${similarity} >= ${TYPO_THRESHOLD}::float8)` };
}
