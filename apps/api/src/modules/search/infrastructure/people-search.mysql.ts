import { LanguageProficiency, Prisma } from '../../../generated/prisma/client.js';
import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type {
  OrderSignals,
  PeopleFilters,
  PeopleSearchStore,
} from '../application/people-search.service.js';

import { inList, keywordSql } from './keyword.mysql.js';

// People search on MySQL (PP1.14-Y3, D-656): the same rules and order as people-search.pg.ts
// (eligibility, blocks, filters, word matches before typo matches, the daily shuffle), with the
// keyword matching of keyword.mysql.ts. Every value is a bound parameter.

const TAG_FILTERS = [
  ['sectors', 'sector'],
  ['interests', 'interest'],
  ['roles', 'role'],
  ['canHelpWith', 'can_help_with'],
  ['lookingFor', 'looking_for'],
] as const;

/** Levels at least as high as the given one, in the enum's order. */
const LEVELS = Object.values(LanguageProficiency);
const atLeast = (level: string) => LEVELS.slice(LEVELS.indexOf(level as (typeof LEVELS)[number]));

const lastActiveDay = Prisma.sql`u.last_active_at IS NULL, DATE(u.last_active_at) DESC`;

/** Without a keyword: the order of people-search.pg.ts (your decision D-g). */
function signalOrder(filters: PeopleFilters, signals: OrderSignals) {
  const tagMatches = TAG_FILTERS.flatMap(([key, kind]) =>
    filters[key].length > 0
      ? [Prisma.sql`(t.kind = ${kind} AND ${inList(Prisma.sql`t.code`, filters[key])})`]
      : [],
  );
  const matched = [
    tagMatches.length > 0
      ? Prisma.sql`(SELECT count(*) FROM profile_tags t WHERE t.profile_id = p.user_id
          AND (${Prisma.join(tagMatches, ' OR ')}))`
      : Prisma.sql`0`,
    Prisma.sql`(SELECT count(*) FROM profile_skills ps JOIN skills s ON s.id = ps.skill_id
      WHERE ps.profile_id = p.user_id AND ${inList(Prisma.sql`s.name_normalized`, filters.skills)})`,
    Prisma.sql`(SELECT count(*) FROM profile_languages l WHERE l.profile_id = p.user_id
      AND ${inList(Prisma.sql`l.code`, filters.languages)})`,
  ];
  const shared = Prisma.sql`(SELECT count(DISTINCT t.code) FROM profile_tags t
    WHERE t.profile_id = p.user_id AND t.kind IN ('sector', 'interest')
      AND ${inList(Prisma.sql`t.code`, signals.codes)})`;
  const mutual = Prisma.sql`(SELECT count(*) FROM connections c WHERE c.status = 'accepted' AND (
    (c.requester_id = p.user_id AND ${inList(Prisma.sql`c.addressee_id`, signals.connections)}) OR
    (c.addressee_id = p.user_id AND ${inList(Prisma.sql`c.requester_id`, signals.connections)})))`;
  return Prisma.sql`(${Prisma.join(matched, ' + ')}) DESC, ${shared} DESC, ${mutual} DESC,
    ${lastActiveDay}`;
}

export const peopleSearchMysql = (prisma: PrismaClient): PeopleSearchStore => ({
  async search(
    filters: PeopleFilters,
    signals: OrderSignals,
    exclude: readonly string[],
    limit: number,
    offset: number,
  ) {
    const where: Prisma.Sql[] = [
      Prisma.sql`d.entity_type = 'profile'`,
      Prisma.sql`u.status = 'active'`,
      Prisma.sql`u.email_verified_at IS NOT NULL`,
      Prisma.sql`p.deleted_at IS NULL`,
      Prisma.sql`NOT ${inList(Prisma.sql`d.entity_id`, exclude)}`,
    ];
    const keyword = filters.q ? keywordSql(filters.q, Prisma.sql`d.member_text`) : null;
    if (keyword) where.push(keyword.matches);
    for (const [key, kind] of TAG_FILTERS) {
      const values = filters[key];
      if (values.length === 0) continue;
      where.push(Prisma.sql`EXISTS (SELECT 1 FROM profile_tags t WHERE t.profile_id = p.user_id
        AND t.kind = ${kind} AND ${inList(Prisma.sql`t.code`, values)})`);
    }
    if (filters.skills.length > 0) {
      where.push(Prisma.sql`EXISTS (SELECT 1 FROM profile_skills ps JOIN skills s ON s.id = ps.skill_id
        WHERE ps.profile_id = p.user_id AND ${inList(Prisma.sql`s.name_normalized`, filters.skills)})`);
    }
    if (filters.languages.length > 0) {
      const level = filters.languageMinLevel
        ? Prisma.sql`AND ${inList(Prisma.sql`l.proficiency`, atLeast(filters.languageMinLevel))}`
        : Prisma.empty;
      where.push(Prisma.sql`EXISTS (SELECT 1 FROM profile_languages l WHERE l.profile_id = p.user_id
        AND ${inList(Prisma.sql`l.code`, filters.languages)} ${level})`);
    }
    if (filters.openToCofound) {
      where.push(Prisma.sql`EXISTS (SELECT 1 FROM profile_tags t WHERE t.profile_id = p.user_id
        AND ((t.kind = 'looking_for' AND t.code = 'co_founder')
          OR (t.kind = 'can_help_with' AND t.code = 'co_founding')))`);
    }
    if (filters.country) where.push(Prisma.sql`p.country_code = ${filters.country}`);
    if (filters.city) where.push(Prisma.sql`LOWER(p.city) = ${filters.city}`);

    const from = Prisma.sql`FROM search_documents d
      JOIN users u ON u.id = d.entity_id
      JOIN profiles p ON p.user_id = d.entity_id
      WHERE ${Prisma.join(where, ' AND ')}`;
    // Word matches first (1 and up, by score), typo matches after (below 1, by similarity).
    const order = keyword
      ? Prisma.sql`CASE WHEN ${keyword.word} THEN 1 + ${keyword.score} / (1 + ${keyword.score})
          ELSE ${keyword.similarity} END DESC, ${lastActiveDay}`
      : signalOrder(filters, signals);
    const rows = await prisma.$queryRaw<{ id: string }[]>`
      SELECT d.entity_id AS id ${from}
      ORDER BY ${order}, MD5(CONCAT(${signals.searcherId}, d.entity_id, ${signals.day})), d.entity_id
      LIMIT ${limit} OFFSET ${offset}`;
    const counted = await prisma.$queryRaw<{ n: bigint }[]>`
      SELECT count(*) AS n FROM (SELECT 1 ${from} LIMIT ${filters.countCap}) capped`;
    return { ids: rows.map((r) => r.id), total: Number(counted[0]?.n ?? 0) };
  },
});
