import type { Router } from 'express';

import type { Container } from '../../container.js';
import { auditService } from '../audit/index.js';

import type { ModerationHoldQuery, ModerationNotices, RolesQuery } from './application/ports.js';
import { auditSettingChanges } from './application/settings-audit.js';
import {
  PrismaModerationHolds,
  PrismaModerationNotices,
  PrismaRolesQuery,
} from './infrastructure/prisma-moderation.queries.js';

// Moderation module (PP1.11): reports, cases, actions, appeals and account restrictions. S01a adds
// the model and the settings audit, S01b the rules, S02a the target ports; the routes come from S03.
// Other modules use only what is exported here: they register their reportable items as targets.

export type {
  ContentStatus,
  ModerationHoldQuery,
  ModerationNotices,
  ModerationTarget,
  NoticeFacts,
  SignedIn,
  StatusChange,
  TargetFacts,
  TargetSnapshot,
} from './application/ports.js';
export { canOpen, moderationTarget, registerModerationTarget } from './application/registry.js';

/** Open cases hold purges of the reported item (D-457). */
export function moderationHolds(container: Pick<Container, 'prisma'>): ModerationHoldQuery {
  return new PrismaModerationHolds(container.prisma);
}

/** The reason and action behind owners' notices (S02b). */
export function moderationNotices(container: Pick<Container, 'prisma'>): ModerationNotices {
  return new PrismaModerationNotices(container.prisma);
}

export function rolesQuery(container: Pick<Container, 'prisma'>): RolesQuery {
  return new PrismaRolesQuery(container.prisma);
}

/** The settings whose changes are audit-logged at start (D-447 answers 3 and A). */
export function auditedSettings(config: Container['config']): Record<string, number> {
  return {
    OPP_UNDER_REVIEW_REPORTERS: config.OPP_UNDER_REVIEW_REPORTERS,
    OPP_REPORTER_MIN_ACCOUNT_AGE_DAYS: config.OPP_REPORTER_MIN_ACCOUNT_AGE_DAYS,
  };
}

/** Called once when the API starts (main.ts). */
export function recordModerationSettings(container: Container): Promise<boolean> {
  return auditSettingChanges({
    audit: auditService(container),
    tx: container.tx,
    current: auditedSettings(container.config),
  });
}

export function register(_container: Container, _router: Router): void {
  // Routes arrive with S03 (reports), S04–S06 (actions, restrictions, appeals).
}
