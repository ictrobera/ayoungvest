import { Prisma } from '../../../generated/prisma/client.js';
import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { PeopleFilters, PeopleSearchStore } from '../application/people-search.service.js';

// People search in PostgreSQL (PP1.9-S03, NET-09, SRS §7.2). Raw SQL for the tsvector and trigram
// operators (rule 4; MySQL form in people-search.mysql.md). Every value is a bound parameter;
// only fixed SQL pieces are joined.
// - Eligible: a profile document whose account is active and verified and whose profile isn't
//   deleted (checked again here, A-2); never the searcher or anyone in a block with them.
// - Keyword: every word as a prefix in the member text (`'word':*`, so `ሀ` finds `ሀና`), or a
//   close trigram match of the whole text typed (typos, partial words). Ranked by both.
// - Filters: any value within a filter, every filter given. Languages with a minimum level
//   match only people who stated a level at least that high.

const TAG_FILTERS = [
  ['sectors', 'sector'],
  ['interests', 'interest'],
  ['roles', 'role'],
  ['canHelpWith', 'can_help_with'],
  ['lookingFor', 'looking_for'],
] as const;

/** `'word1':* & 'word2':*`; words keep only letters, marks, digits, hyphens and periods. */
const prefixQuery = (q: string) =>
  q
    .split(' ')
    .map((word) => word.replace(/[^\p{L}\p{M}\p{N}.-]/gu, ''))
    .filter(Boolean)
    .map((word) => `'${word}':*`)
    .join(' & ');

export const peopleSearchPg = (prisma: PrismaClient): PeopleSearchStore => ({
  async search(filters: PeopleFilters, exclude: readonly string[], limit: number, offset: number) {
    const where: Prisma.Sql[] = [
      Prisma.sql`d.entity_type = 'profile'::"SearchEntityType"`,
      Prisma.sql`u.status = 'active'`,
      Prisma.sql`u.email_verified_at IS NOT NULL`,
      Prisma.sql`p.deleted_at IS NULL`,
      Prisma.sql`NOT (d.entity_id = ANY(${[...exclude]}::text[]))`,
    ];
    // An expression, not the literal 0 (which ORDER BY would read as a column position).
    let rank = Prisma.sql`0::float8`;
    const tsq = filters.q ? prefixQuery(filters.q) : '';
    if (filters.q && tsq) {
      const query = Prisma.sql`to_tsquery('simple', ${tsq})`;
      where.push(Prisma.sql`(d.tsv_member @@ ${query} OR ${filters.q} <% d.member_text)`);
      rank = Prisma.sql`ts_rank(d.tsv_member, ${query}) + word_similarity(${filters.q}, d.member_text)`;
    }
    for (const [key, kind] of TAG_FILTERS) {
      const values = filters[key];
      if (values.length === 0) continue;
      where.push(Prisma.sql`EXISTS (SELECT 1 FROM profile_tags t WHERE t.profile_id = p.user_id
        AND t.kind = ${kind}::"ProfileTagKind" AND t.code = ANY(${values}::text[]))`);
    }
    if (filters.skills.length > 0) {
      where.push(Prisma.sql`EXISTS (SELECT 1 FROM profile_skills ps JOIN skills s ON s.id = ps.skill_id
        WHERE ps.profile_id = p.user_id AND s.name_normalized = ANY(${filters.skills}::text[]))`);
    }
    if (filters.languages.length > 0) {
      const level = filters.languageMinLevel
        ? Prisma.sql`AND l.proficiency >= ${filters.languageMinLevel}::"LanguageProficiency"`
        : Prisma.empty;
      where.push(Prisma.sql`EXISTS (SELECT 1 FROM profile_languages l WHERE l.profile_id = p.user_id
        AND l.code = ANY(${filters.languages}::text[]) ${level})`);
    }
    if (filters.country) where.push(Prisma.sql`p.country_code = ${filters.country}`);
    if (filters.city) where.push(Prisma.sql`lower(p.city) = ${filters.city}`);

    const from = Prisma.sql`FROM search_documents d
      JOIN users u ON u.id = d.entity_id
      JOIN profiles p ON p.user_id = d.entity_id
      WHERE ${Prisma.join(where, ' AND ')}`;
    const rows = await prisma.$queryRaw<{ id: string }[]>`
      SELECT d.entity_id AS id ${from}
      ORDER BY ${rank} DESC, u.last_active_at DESC NULLS LAST, d.entity_id
      LIMIT ${limit} OFFSET ${offset}`;
    const counted = await prisma.$queryRaw<{ n: bigint }[]>`
      SELECT count(*) AS n FROM (SELECT 1 ${from} LIMIT ${filters.countCap}) capped`;
    return { ids: rows.map((r) => r.id), total: Number(counted[0]?.n ?? 0) };
  },
});
