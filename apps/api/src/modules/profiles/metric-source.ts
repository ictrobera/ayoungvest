import type { Container } from '../../container.js';
import { registerMetricSource } from '../admin/index.js';

// This module's rows for the ADM-02 metrics (PP1.13-S02a): onboarding, sectors (each one counts, D-568) and country.
// Only this module's tables; registered by modules/metrics-hooks.ts.

export function registerProfilesMetrics({ prisma }: Pick<Container, 'prisma'>): void {
  registerMetricSource('profiles', {
    async members(userIds) {
      const profiles = await prisma.profile.findMany({
        where: { userId: { in: userIds } },
        select: { userId: true, countryCode: true, onboardingCompletedAt: true },
      });
      const tags = await prisma.profileTag.findMany({
        where: { profileId: { in: userIds }, kind: 'sector' },
        select: { profileId: true, code: true },
        orderBy: { code: 'asc' },
      });
      return profiles.map((p) => ({
        userId: p.userId,
        onboarded: p.onboardingCompletedAt !== null,
        country: p.countryCode,
        sectors: tags.filter((t) => t.profileId === p.userId).map((t) => t.code),
      }));
    },
  });
}
