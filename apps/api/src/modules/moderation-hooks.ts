import type { Container } from '../container.js';

import { registerContentModerationTargets } from './content/moderation-targets.js';
import { registerIdentityModerationHooks } from './identity/moderation-hooks.js';
import { registerNetworkModerationTargets } from './network/moderation-targets.js';
import { registerOpportunityModerationTargets } from './opportunities/moderation-targets.js';
import { registerProfileModerationTargets } from './profiles/moderation-targets.js';
import { registerProjectModerationTargets } from './projects/moderation-targets.js';

// What each module gives moderation (PP1.11): its reportable items (S02a) and its part in account
// restrictions (S05a). The API and the worker both call this (the worker's case follow-ups and the
// suspension-end job need them); registering again replaces. Outside the module indexes to avoid
// cycles.

export function registerModerationHooks(container: Container): void {
  registerContentModerationTargets(container);
  registerNetworkModerationTargets(container);
  registerOpportunityModerationTargets(container);
  registerProfileModerationTargets(container);
  registerProjectModerationTargets(container);
  registerIdentityModerationHooks(container);
}
