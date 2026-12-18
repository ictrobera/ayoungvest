import { Prisma } from '../../../generated/prisma/client.js';
import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type {
  ProjectFilters,
  ProjectSearchStore,
  SortKey,
} from '../application/project-search.service.js';

import { inList, keywordSql } from './keyword.mysql.js';

// Project search on MySQL (PP1.14-Y3, D-656): the same audiences, blocks, filters and paging as
// project-search.pg.ts, with the keyword matching of keyword.mysql.ts. Bound parameters only.

const SORT_COLUMN: Record<Exclude<SortKey, 'relevance'>, Prisma.Sql> = {
  newest: Prisma.sql`d.sort_newest`,
  active: Prisma.sql`d.sort_active`,
  followed: Prisma.sql`d.sort_followed`,
};

/**
 * A cursor key as a double: seconds since 1970 for the time columns (nulls as 0, the oldest).
 * TIMESTAMPDIFF, not UNIX_TIMESTAMP, which would read the stored UTC time in the session's zone.
 */
const keyOf = (sort: Exclude<SortKey, 'relevance'>) =>
  sort === 'followed'
    ? Prisma.sql`CAST(d.sort_followed AS DOUBLE)`
    : Prisma.sql`CAST(COALESCE(TIMESTAMPDIFF(MICROSECOND, '1970-01-01 00:00:00', ${SORT_COLUMN[sort]}), 0) / 1000000 AS DOUBLE)`;

export const projectSearchMysql = (prisma: PrismaClient): ProjectSearchStore => ({
  async search(filters: ProjectFilters, page) {
    const member = filters.audience === 'members';
    const text = member ? Prisma.sql`d.member_text` : Prisma.sql`d.public_text`;
    const where: Prisma.Sql[] = [
      Prisma.sql`d.entity_type = 'project'`,
      member ? Prisma.sql`TRUE` : Prisma.sql`d.audience = 'public'`,
      Prisma.sql`p.deleted_at IS NULL`,
      Prisma.sql`NOT ${inList(Prisma.sql`p.owner_id`, filters.excludeOwners)}`,
    ];
    if (!filters.includeArchived) where.push(Prisma.sql`d.archived = FALSE`);
    const keyword = filters.q ? keywordSql(filters.q, text) : null;
    if (keyword) where.push(keyword.matches);
    if (filters.types.length > 0) where.push(inList(Prisma.sql`p.type`, filters.types));
    if (filters.stages.length > 0) where.push(inList(Prisma.sql`p.stage`, filters.stages));
    if (filters.sectors.length > 0) {
      where.push(Prisma.sql`(${inList(Prisma.sql`p.primary_sector`, filters.sectors)} OR EXISTS (
        SELECT 1 FROM project_tags t WHERE t.project_id = p.id AND t.kind = 'sector'
          AND ${inList(Prisma.sql`t.code`, filters.sectors)}))`);
    }
    if (filters.supportNeeded.length > 0) {
      where.push(Prisma.sql`EXISTS (SELECT 1 FROM project_tags t WHERE t.project_id = p.id
        AND t.kind = 'support_needed' AND ${inList(Prisma.sql`t.code`, filters.supportNeeded)})`);
    }
    if (filters.skills.length > 0) {
      where.push(Prisma.sql`EXISTS (SELECT 1 FROM project_skills ps JOIN skills s ON s.id = ps.skill_id
        WHERE ps.project_id = p.id AND ${inList(Prisma.sql`s.name_normalized`, filters.skills)})`);
    }
    if (filters.country) where.push(Prisma.sql`p.country_code = ${filters.country}`);
    if (filters.city) where.push(Prisma.sql`LOWER(p.city) = ${filters.city}`);

    const base = Prisma.sql`FROM search_documents d JOIN projects p ON p.id = d.entity_id`;
    const filter = Prisma.join(where, ' AND ');
    const counted = await prisma.$queryRaw<{ n: bigint }[]>`
      SELECT count(*) AS n FROM (SELECT 1 ${base} WHERE ${filter} LIMIT ${filters.countCap}) capped`;
    const total = Number(counted[0]?.n ?? 0);

    if (page.sort === 'relevance') {
      const rank = keyword ? Prisma.sql`${keyword.relevance} DESC,` : Prisma.empty;
      const rows = await prisma.$queryRaw<{ id: string }[]>`
        SELECT d.entity_id AS id ${base} WHERE ${filter}
        ORDER BY ${rank} d.sort_newest IS NULL, d.sort_newest DESC, d.entity_id
        LIMIT ${page.limit} OFFSET ${page.offset}`;
      return { ids: rows.map((r) => r.id), total, last: null };
    }
    // Keyset paging: newest first by the sort key, then by id.
    const key = keyOf(page.sort);
    const after = page.after
      ? Prisma.sql`AND (${key} < ${page.after.value} OR (${key} = ${page.after.value} AND d.entity_id > ${page.after.id}))`
      : Prisma.empty;
    const rows = await prisma.$queryRaw<{ id: string; value: number }[]>`
      SELECT d.entity_id AS id, ${key} AS value ${base} WHERE ${filter} ${after}
      ORDER BY ${key} DESC, d.entity_id
      LIMIT ${page.limit}`;
    const lastRow = rows.at(-1);
    return {
      ids: rows.map((r) => r.id),
      total,
      last: lastRow ? { value: Number(lastRow.value), id: lastRow.id } : null,
    };
  },
});
