import type { Container } from '../container.js';

import { registerAdminPrivacy } from './admin/privacy-adapter.js';
import { registerContentPrivacy } from './content/privacy-adapter.js';
import { registerIdentityPrivacy } from './identity/privacy-adapter.js';
import { registerModerationPrivacy } from './moderation/privacy-adapter.js';
import { registerNetworkPrivacy } from './network/privacy-adapter.js';
import { registerNotificationPrivacy } from './notifications/privacy-adapter.js';
import { registerOpportunityPrivacy } from './opportunities/privacy-adapter.js';
import { registerPrivacyTables } from './privacy/privacy-adapter.js';
import { registerProfilePrivacy } from './profiles/privacy-adapter.js';
import { registerProjectPrivacy } from './projects/privacy-adapter.js';
import { registerSearchPrivacy } from './search/privacy-adapter.js';

// What each module gives account deletion and export (PP1.12-S02): its eraser and exporter.
// Registering touches no database, so the coverage test registers them too; registering again
// replaces. Outside the module indexes to avoid cycles (as moderation-hooks.ts).

export function registerPrivacyHooks(container: Container): void {
  registerProjectPrivacy(container);
  registerContentPrivacy(container);
  registerOpportunityPrivacy(container);
  registerModerationPrivacy(container);
  registerPrivacyTables(container);
  registerAdminPrivacy(container); // PP1.13-S01a
  registerIdentityPrivacy(container);
  registerProfilePrivacy(container);
  registerNetworkPrivacy(container);
  registerNotificationPrivacy(container);
  registerSearchPrivacy(container);
}
