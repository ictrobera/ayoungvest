import { Prisma } from '../../../generated/prisma/client.js';
import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type {
  OrderSignals,
  PeopleFilters,
  PeopleSearchStore,
} from '../application/people-search.service.js';

import { typoSqlPg } from './keyword.pg.js';

// People search in PostgreSQL (PP1.9-S03, NET-09, SRS §7.2). Raw SQL for the tsvector and the
// trigram count (keyword.pg.ts, no pg_trgm: D-678) (rule 4; MySQL form in people-search.mysql.ts). Every value is a bound parameter;
// only fixed SQL pieces are joined.
// - Eligible: a profile document whose account is active and verified and whose profile isn't
//   deleted (checked again here, A-2); never the searcher or anyone in a block with them.
// - Keyword: every word as a prefix in the member text (`'word':*`, so `ሀ` finds `ሀና`), or a
//   close trigram match of the whole text typed (typos, partial words). Word matches rank first.
// - Filters: any value within a filter, every filter given. Languages with a minimum level
//   match only people who stated a level at least that high. "Open to co-found" (FD-5c) matches
//   either co_founder in looking for or co_founding in can help with.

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

const keywordOrder = (rank: Prisma.Sql) =>
  Prisma.sql`${rank} DESC, date_trunc('day', u.last_active_at) DESC NULLS LAST`;

/**
 * Without a keyword (your decision D-g): how many of the chosen filter values the person matches;
 * then sectors and interests shared with the searcher; then mutual connections; then the day
 * they were last active. Equal scores are shuffled once a day (md5 of searcher, person and day),
 * so the same people don't always come first. No other personal attribute is used.
 */
function signalOrder(filters: PeopleFilters, signals: OrderSignals) {
  const tagMatches = TAG_FILTERS.flatMap(([key, kind]) =>
    filters[key].length > 0
      ? [Prisma.sql`(t.kind = ${kind}::"ProfileTagKind" AND t.code = ANY(${filters[key]}::text[]))`]
      : [],
  );
  const matched = [
    tagMatches.length > 0
      ? Prisma.sql`(SELECT count(*) FROM profile_tags t WHERE t.profile_id = p.user_id
          AND (${Prisma.join(tagMatches, ' OR ')}))`
      : Prisma.sql`0`,
    Prisma.sql`(SELECT count(*) FROM profile_skills ps JOIN skills s ON s.id = ps.skill_id
      WHERE ps.profile_id = p.user_id AND s.name_normalized = ANY(${filters.skills}::text[]))`,
    Prisma.sql`(SELECT count(*) FROM profile_languages l WHERE l.profile_id = p.user_id
      AND l.code = ANY(${filters.languages}::text[]))`,
  ];
  const shared = Prisma.sql`(SELECT count(DISTINCT t.code) FROM profile_tags t
    WHERE t.profile_id = p.user_id AND t.kind IN ('sector', 'interest')
      AND t.code = ANY(${signals.codes}::text[]))`;
  const mutual = Prisma.sql`(SELECT count(*) FROM connections c WHERE c.status = 'accepted' AND (
    (c.requester_id = p.user_id AND c.addressee_id = ANY(${signals.connections}::text[])) OR
    (c.addressee_id = p.user_id AND c.requester_id = ANY(${signals.connections}::text[]))))`;
  return Prisma.sql`(${Prisma.join(matched, ' + ')}) DESC, ${shared} DESC, ${mutual} DESC,
    date_trunc('day', u.last_active_at) DESC NULLS LAST`;
}

export const peopleSearchPg = (prisma: PrismaClient): PeopleSearchStore => ({
  async search(
    filters: PeopleFilters,
    signals: OrderSignals,
    exclude: readonly string[],
    limit: number,
    offset: number,
  ) {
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
      const typo = typoSqlPg(filters.q, Prisma.sql`d.member_text`);
      const close = typo ? typo.close : Prisma.sql`FALSE`;
      where.push(Prisma.sql`(d.tsv_member @@ ${query} OR ${close})`);
      // Word matches first, by ts_rank; typo matches after, by similarity. Similarity is computed
      // only for those, not for every match: a broad word ("Ethiopia") took 91 ms over 10,000
      // profiles with it, 27 ms without (PP1.14-S10, D-605).
      rank = Prisma.sql`CASE WHEN d.tsv_member @@ ${query} THEN 1 + ts_rank(d.tsv_member, ${query})
        ELSE ${typo ? typo.similarity : Prisma.sql`0::float8`} END`;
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
    if (filters.openToCofound) {
      where.push(Prisma.sql`EXISTS (SELECT 1 FROM profile_tags t WHERE t.profile_id = p.user_id
        AND ((t.kind = 'looking_for'::"ProfileTagKind" AND t.code = 'co_founder')
          OR (t.kind = 'can_help_with'::"ProfileTagKind" AND t.code = 'co_founding')))`);
    }
    if (filters.country) where.push(Prisma.sql`p.country_code = ${filters.country}`);
    if (filters.city) where.push(Prisma.sql`lower(p.city) = ${filters.city}`);

    const from = Prisma.sql`FROM search_documents d
      JOIN users u ON u.id = d.entity_id
      JOIN profiles p ON p.user_id = d.entity_id
      WHERE ${Prisma.join(where, ' AND ')}`;
    const order = filters.q && tsq ? keywordOrder(rank) : signalOrder(filters, signals);
    const rows = await prisma.$queryRaw<{ id: string }[]>`
      SELECT d.entity_id AS id ${from}
      ORDER BY ${order}, md5(${signals.searcherId} || d.entity_id || ${signals.day}), d.entity_id
      LIMIT ${limit} OFFSET ${offset}`;
    const counted = await prisma.$queryRaw<{ n: bigint }[]>`
      SELECT count(*) AS n FROM (SELECT 1 ${from} LIMIT ${filters.countCap}) capped`;
    return { ids: rows.map((r) => r.id), total: Number(counted[0]?.n ?? 0) };
  },
});
