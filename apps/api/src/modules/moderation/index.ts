import type { Router } from 'express';

import type { Container } from '../../container.js';
import { auditService } from '../audit/index.js';

import { auditSettingChanges } from './application/settings-audit.js';

// Moderation module (PP1.11): reports, cases, actions, appeals and account restrictions. S01a adds
// the model and the settings audit; the rules come in S01b, the routes from S03. Other modules use
// only what is exported here.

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
