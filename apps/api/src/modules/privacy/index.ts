import type { Container } from '../../container.js';

import type { RetentionSettings } from './domain/retention-rules.js';

// Privacy module (PP1.12): account deletion, data export, data-subject requests and retention.
// S01 adds the model, the ports and registry, the retention rules and the coverage guard; S02 the
// adapters (in each module, registered by modules/privacy-hooks.ts), S03–S05 the flows. Other modules use only what is exported here: they
// register an eraser and an exporter for the personal data they own.

export type {
  ErasePreview,
  EraseOptions,
  ExportPart,
  PersonalDataEraser,
  PersonalDataExporter,
} from './application/ports.js';
export { registerEraser, registerExporter } from './application/deletion-plan.registry.js';
export { pseudonymFor } from './domain/pseudonym.js';
export { displayNames, iso } from './infrastructure/display-names.js';

/** The retention settings from the configuration (the retention job, S05). */
export function retentionSettings(config: Container['config']): RetentionSettings {
  return {
    exportLinkTtlDays: config.EXPORT_LINK_TTL_DAYS,
    authTokenDays: config.RETENTION_AUTH_TOKEN_DAYS,
    outboxDays: config.RETENTION_OUTBOX_DAYS,
    deletedContentDays: config.RETENTION_DELETED_CONTENT_DAYS,
    closedOpportunityDays: config.RETENTION_CLOSED_OPPORTUNITY_DAYS,
    reviewDays: config.RETENTION_REVIEW_DAYS,
  };
}
