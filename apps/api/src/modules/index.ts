import type { Router } from 'express';

import type { Container } from '../container.js';

import * as admin from './admin/index.js';
import * as audit from './audit/index.js';
import * as content from './content/index.js';
import { registerContentNotifications } from './content/notifications.js';
import * as cspReports from './csp-reports/index.js';
import * as files from './files/index.js';
import * as health from './health/index.js';
import * as identity from './identity/index.js';
import { registerMetricsHooks } from './metrics-hooks.js';
import * as moderation from './moderation/index.js';
import { registerModerationNotifications } from './moderation/notifications.js';
import { registerModerationHooks } from './moderation-hooks.js';
import * as network from './network/index.js';
import { registerNetworkNotifications } from './network/notifications.js';
import * as notifications from './notifications/index.js';
import * as opportunities from './opportunities/index.js';
import { registerOpportunityNotifications } from './opportunities/notifications.js';
import * as privacy from './privacy/index.js';
import { registerPrivacyHooks } from './privacy-hooks.js';
import * as profiles from './profiles/index.js';
import * as projects from './projects/index.js';
import { registerProjectNotifications } from './projects/notifications.js';
import * as search from './search/index.js';
import * as seo from './seo/index.js';
import * as web from './web/index.js';

// Every module exports `register(container, router)` from its index.ts; the router is mounted at
// /api/v1. Modules register in this order (plan M0.2 "Integration"); identity comes first so its
// session middleware (PP1.1-S03) runs before every other module; then audit (PP1.2-S01), admin
// (PP1.2-S02), network (PP1.5), profiles (PP1.3), notifications (PP1.4) and projects (PP1.6).
export type Module = { register(container: Container, router: Router): void };

export const modules: readonly Module[] = [
  // Disk files (PP1.14-Y1) before identity: no session or database work per file.
  files,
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
  // The sitemap index and the profiles and projects sitemaps (PP1.14-S04).
  seo,
  // Reports, moderation and appeals (PP1.11), and each module's part in them (S02a, S05a); the
  // hooks live outside the module indexes to avoid cycles.
  moderation,
  {
    register: (container) => registerModerationHooks(container),
  },
  // Links in the reporters' notices (PP1.11-S03b); outside the moderation index.
  { register: (container) => registerModerationNotifications(container) },
  // Account deletion and export (PP1.12): the routes (S03), and each module's eraser and exporter
  // (S02).
  privacy,
  { register: (container) => registerPrivacyHooks(container) },
  // Each module's rows for the admin metrics (PP1.13-S02b: today is computed live).
  { register: (container) => registerMetricsHooks(container) },
  // The web's CSP violation reports (PP1.14-S02).
  cspReports,
  // robots.txt and, on Yegara, the link-preview pages (PP1.14-Y5).
  web,
  health,
];
