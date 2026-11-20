import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { PersonCard, PersonCards } from '../application/people-search.service.js';

// What a people search result shows (PP1.9-S03): name, headline, photo, place, languages with
// levels (in the person's order) and skills (for the "matched skills" line). Fields members see
// on profiles anyway; never the email or the bio.

export class PrismaPersonCards implements PersonCards {
  constructor(private readonly prisma: PrismaClient) {}

  async cards(userIds: readonly string[]): Promise<PersonCard[]> {
    if (userIds.length === 0) return [];
    const rows = await this.prisma.profile.findMany({
      where: { userId: { in: [...userIds] } },
      select: {
        userId: true,
        displayName: true,
        headline: true,
        avatarKey: true,
        countryCode: true,
        city: true,
        languages: { orderBy: { position: 'asc' }, select: { code: true, proficiency: true } },
        skills: { select: { skill: { select: { name: true, nameNormalized: true } } } },
      },
    });
    return rows.map((r) => ({
      userId: r.userId,
      displayName: r.displayName,
      headline: r.headline,
      avatarKey: r.avatarKey,
      countryCode: r.countryCode,
      city: r.city,
      languages: r.languages,
      skills: r.skills.map((s) => ({ name: s.skill.name, key: s.skill.nameNormalized })),
    }));
  }
}
