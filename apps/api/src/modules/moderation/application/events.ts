import type { ReportTargetType } from '@ayoungvest/shared';

import type { CaseOutcome } from './ports.js';

// Moderation events (PP1.11-S03b, D-473). S04 publishes CaseResolved when a case closes, after
// setting each report's status; S03b's handlers send the reporters' notices, clear an opportunity's
// "Under review" badge on "no violation" and track report abuse.

declare module '../../../shared/application/events.js' {
  interface DomainEventMap {
    CaseResolved: {
      caseId: string;
      targetType: ReportTargetType;
      targetId: string;
      outcome: CaseOutcome;
    };
  }
}

export {};
