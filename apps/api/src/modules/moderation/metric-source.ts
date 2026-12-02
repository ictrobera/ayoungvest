import { MODERATION_QUEUES } from '@ayoungvest/shared';

import type { Container } from '../../container.js';
import { registerMetricSource } from '../admin/index.js';

import { PrismaModerationStats } from './infrastructure/prisma-moderation-stats.js';

// This module's rows for the ADM-02 metrics (PP1.13-S02a): cases opened and resolved, actions by type,
// in every queue. Read by PrismaModerationStats (S02c); registered by modules/metrics-hooks.ts.

export function registerModerationMetrics({ prisma }: Pick<Container, 'prisma'>): void {
  const stats = new PrismaModerationStats(prisma);
  registerMetricSource('moderation', {
    events: (from, to) => stats.events(MODERATION_QUEUES, from, to),
  });
}
