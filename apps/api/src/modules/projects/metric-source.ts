import type { Container } from '../../container.js';
import { registerMetricSource } from '../admin/index.js';

// This module's rows for the ADM-02 metrics (PP1.13-S02a): first publication, by main sector and country.
// Only this module's tables; registered by modules/metrics-hooks.ts.

export function registerProjectsMetrics({ prisma }: Pick<Container, 'prisma'>): void {
  registerMetricSource('projects', {
    async events(from, to) {
      const projects = await prisma.project.findMany({
        where: { publishedAt: { gte: from, lt: to } },
        select: { publishedAt: true, primarySector: true, countryCode: true },
      });
      return projects.map((p) => ({
        metric: 'projects_published' as const,
        at: p.publishedAt!,
        dims: { sector: p.primarySector, country: p.countryCode },
      }));
    },
  });
}
