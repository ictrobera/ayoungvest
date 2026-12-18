import { Prisma } from '../../../generated/prisma/client.js';
import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type {
  ProjectFilters,
  ProjectSearchStore,
  SortKey,
} from '../application/project-search.service.js';

import { typoSqlPg } from './keyword.pg.js';

// Project search in PostgreSQL (PP1.9-S06, PRJ-09, PRJ-06; D-f). Raw SQL for the text operators
// (rule 4; MySQL form in project-search.mysql.ts); every value is a bound parameter.
// - Visitors: Public summary documents only, matched on the public text (summary fields).
// - Members: Public summary and Members documents, matched on the member text; never a project
//   whose owner is in a block with them.
// Invited only, Private, drafts, deleted and hidden projects have no document at all (S01).

const SORT_COLUMN: Record<Exclude<SortKey, 'relevance'>, Prisma.Sql> = {
  newest: Prisma.sql`d.sort_newest`,
  active: Prisma.sql`d.sort_active`,
  followed: Prisma.sql`d.sort_followed`,
};

const prefixQuery = (q: string) =>
  q
    .split(' ')
    .map((word) => word.replace(/[^\p{L}\p{M}\p{N}.-]/gu, ''))
    .filter(Boolean)
    .map((word) => `'${word}':*`)
    .join(' & ');

export const projectSearchPg = (prisma: PrismaClient): ProjectSearchStore => ({
  async search(filters: ProjectFilters, page) {
    const member = filters.audience === 'members';
    const tsv = member ? Prisma.sql`d.tsv_member` : Prisma.sql`d.tsv_public`;
    const text = member ? Prisma.sql`d.member_text` : Prisma.sql`d.public_text`;
    const where: Prisma.Sql[] = [
      Prisma.sql`d.entity_type = 'project'::"SearchEntityType"`,
      member ? Prisma.sql`TRUE` : Prisma.sql`d.audience = 'public'::"SearchAudience"`,
      Prisma.sql`p.deleted_at IS NULL`,
      Prisma.sql`NOT (p.owner_id = ANY(${[...filters.excludeOwners]}::text[]))`,
    ];
    if (!filters.includeArchived) where.push(Prisma.sql`d.archived = false`);
    let rank = Prisma.sql`0::float8`;
    const tsq = filters.q ? prefixQuery(filters.q) : '';
    if (filters.q && tsq) {
      const query = Prisma.sql`to_tsquery('simple', ${tsq})`;
      // The trigram count stands in for pg_trgm's `<%` and word_similarity() (D-678).
      const typo = typoSqlPg(filters.q, text);
      where.push(Prisma.sql`(${tsv} @@ ${query} OR ${typo ? typo.close : Prisma.sql`FALSE`})`);
      rank = Prisma.sql`ts_rank(${tsv}, ${query}) + ${typo ? typo.similarity : Prisma.sql`0::float8`}`;
    }
    if (filters.types.length > 0) where.push(Prisma.sql`p.type = ANY(${filters.types}::text[])`);
    if (filters.stages.length > 0) where.push(Prisma.sql`p.stage = ANY(${filters.stages}::text[])`);
    if (filters.sectors.length > 0) {
      where.push(Prisma.sql`(p.primary_sector = ANY(${filters.sectors}::text[]) OR EXISTS (
        SELECT 1 FROM project_tags t WHERE t.project_id = p.id AND t.kind = 'sector'
          AND t.code = ANY(${filters.sectors}::text[])))`);
    }
    if (filters.supportNeeded.length > 0) {
      where.push(Prisma.sql`EXISTS (SELECT 1 FROM project_tags t WHERE t.project_id = p.id
        AND t.kind = 'support_needed' AND t.code = ANY(${filters.supportNeeded}::text[]))`);
    }
    if (filters.skills.length > 0) {
      where.push(Prisma.sql`EXISTS (SELECT 1 FROM project_skills ps JOIN skills s ON s.id = ps.skill_id
        WHERE ps.project_id = p.id AND s.name_normalized = ANY(${filters.skills}::text[]))`);
    }
    if (filters.country) where.push(Prisma.sql`p.country_code = ${filters.country}`);
    if (filters.city) where.push(Prisma.sql`lower(p.city) = ${filters.city}`);

    const base = Prisma.sql`FROM search_documents d JOIN projects p ON p.id = d.entity_id`;
    const counted = await prisma.$queryRaw<{ n: bigint }[]>`
      SELECT count(*) AS n FROM (SELECT 1 ${base} WHERE ${Prisma.join(where, ' AND ')}
        LIMIT ${filters.countCap}) capped`;
    const total = Number(counted[0]?.n ?? 0);

    if (page.sort === 'relevance') {
      const rows = await prisma.$queryRaw<{ id: string }[]>`
        SELECT d.entity_id AS id ${base} WHERE ${Prisma.join(where, ' AND ')}
        ORDER BY ${rank} DESC, d.sort_newest DESC NULLS LAST, d.entity_id
        LIMIT ${page.limit} OFFSET ${page.offset}`;
      return { ids: rows.map((r) => r.id), total, last: null };
    }
    // Keyset paging: newest first by the sort key, then by id; nulls sort as the oldest.
    const column = SORT_COLUMN[page.sort];
    const key =
      page.sort === 'followed'
        ? Prisma.sql`${column}::float8`
        : Prisma.sql`COALESCE(extract(epoch from ${column}), 0)::float8`;
    const after = page.after
      ? Prisma.sql`AND (${key} < ${page.after.value} OR (${key} = ${page.after.value} AND d.entity_id > ${page.after.id}))`
      : Prisma.empty;
    const rows = await prisma.$queryRaw<{ id: string; value: number }[]>`
      SELECT d.entity_id AS id, ${key} AS value ${base} WHERE ${Prisma.join(where, ' AND ')} ${after}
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
