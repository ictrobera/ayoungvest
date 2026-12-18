import { Prisma } from '../../../generated/prisma/client.js';
import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import { inList, keywordSql } from '../../search/index.js';
import type { HubFilters, HubSearchStore } from '../application/hub.service.js';

// Hub search on MySQL (PP1.14-Y3, D-656): the same listings, "open now" by the clock and order as
// opportunity-search.pg.ts, with the search module's keyword matching. Bound parameters only.

const UNCONFIRMED_DEADLINE = Prisma.sql`JSON_CONTAINS(o.unconfirmed_fields, '"deadline"')`;

export const opportunitySearchMysql = (prisma: PrismaClient): HubSearchStore => ({
  async search(filters: HubFilters, page: { limit: number; offset: number; countCap: number }) {
    const now = filters.now;
    const openNow = Prisma.sql`(o.status = 'open' AND (o.is_rolling OR o.deadline_at > ${now}))`;
    const closedNow = Prisma.sql`(o.status = 'closed' OR (o.status = 'open' AND NOT o.is_rolling AND o.deadline_at <= ${now}))`;
    const where: Prisma.Sql[] = [
      Prisma.sql`d.entity_type = 'opportunity'`,
      Prisma.sql`o.hidden = FALSE`,
      filters.status === 'open'
        ? openNow
        : filters.status === 'closed'
          ? closedNow
          : Prisma.sql`(${openNow} OR ${closedNow})`,
    ];
    const keyword = filters.q ? keywordSql(filters.q, Prisma.sql`d.public_text`) : null;
    if (keyword) where.push(keyword.matches);
    if (filters.types.length > 0) where.push(inList(Prisma.sql`o.type`, filters.types));
    for (const [kind, codes] of [
      ['sector', filters.sectors],
      ['stage', filters.stages],
      ['geography', filters.geographies],
    ] as const) {
      if (codes.length === 0) continue;
      where.push(Prisma.sql`EXISTS (SELECT 1 FROM opportunity_tags t WHERE t.opportunity_id = o.id
        AND t.kind = ${kind} AND ${inList(Prisma.sql`t.code`, codes)})`);
    }
    if (filters.deadlineWithinDays !== null) {
      const until = new Date(now.getTime() + filters.deadlineWithinDays * 86_400_000);
      where.push(Prisma.sql`(NOT o.is_rolling AND o.deadline_at > ${now}
        AND o.deadline_at <= ${until} AND NOT ${UNCONFIRMED_DEADLINE})`);
    }
    if (filters.verifiedOnly) where.push(Prisma.sql`o.verification_status = 'verified'`);

    const base = Prisma.sql`FROM search_documents d JOIN opportunities o ON o.id = d.entity_id`;
    const filter = Prisma.join(where, ' AND ');
    const rank = keyword ? Prisma.sql`${keyword.relevance} DESC,` : Prisma.empty;
    const counted = await prisma.$queryRaw<{ n: bigint }[]>`
      SELECT count(*) AS n FROM (SELECT 1 ${base} WHERE ${filter} LIMIT ${page.countCap}) capped`;
    const rows = await prisma.$queryRaw<{ id: string }[]>`
      SELECT o.id ${base} WHERE ${filter}
      ORDER BY ${rank}
        (o.verification_status = 'verified') DESC,
        (o.review_state = 'normal') DESC,
        (o.is_rolling OR o.deadline_at IS NULL OR ${UNCONFIRMED_DEADLINE}) ASC,
        o.deadline_at IS NULL, o.deadline_at ASC,
        o.created_at DESC,
        o.id
      LIMIT ${page.limit} OFFSET ${page.offset}`;
    return { ids: rows.map((r) => r.id), total: Number(counted[0]?.n ?? 0) };
  },
});
