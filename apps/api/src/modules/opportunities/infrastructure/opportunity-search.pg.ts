import { Prisma } from '../../../generated/prisma/client.js';
import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import { typoSqlPg } from '../../search/index.js';
import type { HubFilters, HubSearchStore } from '../application/hub.service.js';

// Hub search in PostgreSQL (PP1.10-S04a; OPP-03, OPP-05; D-422). Raw SQL for the text operators
// (rule 4; MySQL form in opportunity-search.mysql.ts); every value is a bound parameter. Only open
// and closed listings that aren't hidden have a document (the index handlers). "Open" is decided
// by the clock here, so a listing past its deadline drops out before the close job runs (OPP-03a).
// Order: keyword relevance, verified before unverified, normal before "Under review", soonest
// confirmed deadline (rolling and unconfirmed after), newest.

const prefixQuery = (q: string) =>
  q
    .split(' ')
    .map((word) => word.replace(/[^\p{L}\p{M}\p{N}.-]/gu, ''))
    .filter(Boolean)
    .map((word) => `'${word}':*`)
    .join(' & ');

const UNCONFIRMED_DEADLINE = Prisma.sql`o.unconfirmed_fields @> '["deadline"]'::jsonb`;

export const opportunitySearchPg = (prisma: PrismaClient): HubSearchStore => ({
  async search(filters: HubFilters, page: { limit: number; offset: number; countCap: number }) {
    const now = filters.now;
    const openNow = Prisma.sql`(o.status = 'open'::"OpportunityStatus" AND (o.is_rolling OR o.deadline_at > ${now}))`;
    const closedNow = Prisma.sql`(o.status = 'closed'::"OpportunityStatus" OR (o.status = 'open'::"OpportunityStatus" AND NOT o.is_rolling AND o.deadline_at <= ${now}))`;
    const where: Prisma.Sql[] = [
      Prisma.sql`d.entity_type = 'opportunity'::"SearchEntityType"`,
      Prisma.sql`o.hidden = false`,
      filters.status === 'open'
        ? openNow
        : filters.status === 'closed'
          ? closedNow
          : Prisma.sql`(${openNow} OR ${closedNow})`,
    ];
    let rank = Prisma.sql`0::float8`;
    const tsq = filters.q ? prefixQuery(filters.q) : '';
    if (filters.q && tsq) {
      const query = Prisma.sql`to_tsquery('simple', ${tsq})`;
      // The trigram count stands in for pg_trgm's `<%` and word_similarity() (D-678).
      const typo = typoSqlPg(filters.q, Prisma.sql`d.public_text`);
      const close = typo ? typo.close : Prisma.sql`FALSE`;
      const similarity = typo ? typo.similarity : Prisma.sql`0::float8`;
      where.push(Prisma.sql`(d.tsv_public @@ ${query} OR ${close})`);
      rank = Prisma.sql`ts_rank(d.tsv_public, ${query}) + ${similarity}`;
    }
    if (filters.types.length > 0) where.push(Prisma.sql`o.type = ANY(${filters.types}::text[])`);
    for (const [kind, codes] of [
      ['sector', filters.sectors],
      ['stage', filters.stages],
      ['geography', filters.geographies],
    ] as const) {
      if (codes.length === 0) continue;
      where.push(Prisma.sql`EXISTS (SELECT 1 FROM opportunity_tags t WHERE t.opportunity_id = o.id
        AND t.kind = ${kind}::"OpportunityTagKind" AND t.code = ANY(${codes}::text[]))`);
    }
    if (filters.deadlineWithinDays !== null) {
      const until = new Date(now.getTime() + filters.deadlineWithinDays * 86_400_000);
      where.push(Prisma.sql`(NOT o.is_rolling AND o.deadline_at > ${now}
        AND o.deadline_at <= ${until} AND NOT ${UNCONFIRMED_DEADLINE})`);
    }
    if (filters.verifiedOnly) {
      where.push(Prisma.sql`o.verification_status = 'verified'::"VerificationStatus"`);
    }

    const base = Prisma.sql`FROM search_documents d JOIN opportunities o ON o.id = d.entity_id`;
    const filter = Prisma.join(where, ' AND ');
    const counted = await prisma.$queryRaw<{ n: bigint }[]>`
      SELECT count(*) AS n FROM (SELECT 1 ${base} WHERE ${filter} LIMIT ${page.countCap}) capped`;
    const rows = await prisma.$queryRaw<{ id: string }[]>`
      SELECT o.id ${base} WHERE ${filter}
      ORDER BY ${rank} DESC,
        (o.verification_status = 'verified'::"VerificationStatus") DESC,
        (o.review_state = 'normal'::"OpportunityReviewState") DESC,
        (o.is_rolling OR o.deadline_at IS NULL OR ${UNCONFIRMED_DEADLINE}) ASC,
        o.deadline_at ASC NULLS LAST,
        o.created_at DESC,
        o.id
      LIMIT ${page.limit} OFFSET ${page.offset}`;
    return { ids: rows.map((r) => r.id), total: Number(counted[0]?.n ?? 0) };
  },
});
