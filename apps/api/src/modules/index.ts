import type { Router } from 'express';

import type { Container } from '../container.js';

import * as admin from './admin/index.js';
import * as audit from './audit/index.js';
import * as content from './content/index.js';
import { registerContentModerationTargets } from './content/moderation-targets.js';
import { registerContentNotifications } from './content/notifications.js';
import * as health from './health/index.js';
import * as identity from './identity/index.js';
import * as moderation from './moderation/index.js';
import { registerModerationNotifications } from './moderation/notifications.js';
import * as network from './network/index.js';
import { registerNetworkModerationTargets } from './network/moderation-targets.js';
import { registerNetworkNotifications } from './network/notifications.js';
import * as notifications from './notifications/index.js';
import * as opportunities from './opportunities/index.js';
import { registerOpportunityModerationTargets } from './opportunities/moderation-targets.js';
import { registerOpportunityNotifications } from './opportunities/notifications.js';
import * as profiles from './profiles/index.js';
import { registerProfileModerationTargets } from './profiles/moderation-targets.js';
import * as projects from './projects/index.js';
import { registerProjectModerationTargets } from './projects/moderation-targets.js';
import { registerProjectNotifications } from './projects/notifications.js';
import * as search from './search/index.js';

// Every module exports `register(container, router)` from its index.ts; the router is mounted at
// /api/v1. Modules register in this order (plan M0.2 "Integration"); identity comes first so its
// session middleware (PP1.1-S03) runs before every other module; then audit (PP1.2-S01), admin
// (PP1.2-S02), network (PP1.5), profiles (PP1.3), notifications (PP1.4) and projects (PP1.6).
export type Module = { register(container: Container, router: Router): void };

export const modules: readonly Module[] = [
  identity,
  audit,
  admin,
  network,
  // Links in network notifications (PP1.5-S03); outside the network index to avoid a cycle.
  { register: (container) => registerNetworkNotifications(container) },
  profiles,
  notifications,
  projects,
  // Links in project notifications (PP1.6-S06); outside the projects index to avoid a cycle.
  { register: (container) => registerProjectNotifications(container) },
  // Posts, updates, comments (PP1.8).
  content,
  // Links in post notifications (PP1.8-S04); outside the content index to avoid a cycle.
  { register: (container) => registerContentNotifications(container) },
  // Search (PP1.9).
  search,
  // Opportunity Hub (PP1.10).
  opportunities,
  // Links in opportunity notifications (PP1.10-S03a); outside the index to avoid a cycle.
  { register: (container) => registerOpportunityNotifications(container) },
  // Reports, moderation and appeals (PP1.11), and the reportable items of each module (S02a);
  // the targets live outside the module indexes to avoid cycles.
  moderation,
  {
    register: (container) => {
      registerContentModerationTargets(container);
      registerNetworkModerationTargets(container);
      registerOpportunityModerationTargets(container);
      registerProfileModerationTargets(container);
      registerProjectModerationTargets(container);
    },
  },
  // Links in the reporters' notices (PP1.11-S03b); outside the moderation index.
  { register: (container) => registerModerationNotifications(container) },
  health,
];
