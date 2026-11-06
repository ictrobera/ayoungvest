import type { Router } from 'express';

import type { Container } from '../../container.js';

// Profiles module (PP1.3): data model and visibility policy (S02); the profile API, entries,
// photos and pages follow in S03–S09.
export { canViewProfile, type ViewableProfile } from './domain/profile.policy.js';
export { isYearMonth, normalizeSkillName } from './domain/profile.js';
export { noBlocks, type BlockQuery } from './application/ports.js';

export function register(_container: Container, _router: Router): void {
  // No routes yet (S03 adds them).
}
