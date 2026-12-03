import type { Container } from '../container.js';

import { registerIdentityMetrics } from './identity/metric-source.js';
import { registerModerationMetrics } from './moderation/metric-source.js';
import { registerNetworkMetrics } from './network/metric-source.js';
import { registerOpportunitiesMetrics } from './opportunities/metric-source.js';
import { registerPrivacyMetrics } from './privacy/metric-source.js';
import { registerProfilesMetrics } from './profiles/metric-source.js';
import { registerProjectsMetrics } from './projects/metric-source.js';

// Each module's rows for the ADM-02 metrics (PP1.13-S02a), registered with the admin module; each
// reads only its own tables. Outside the module indexes, like privacy-hooks.ts.

export function registerMetricsHooks(container: Pick<Container, 'prisma'>): void {
  registerIdentityMetrics(container);
  registerProfilesMetrics(container);
  registerProjectsMetrics(container);
  registerNetworkMetrics(container);
  registerOpportunitiesMetrics(container);
  registerModerationMetrics(container);
  registerPrivacyMetrics(container);
}
