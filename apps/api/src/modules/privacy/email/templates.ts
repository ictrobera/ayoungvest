import { defineEmailTemplate } from '../../../shared/infrastructure/email/templates.js';

// Account deletion emails (PP1.12-S03a; PRF-08). Essential account email: the current address,
// verified or not, no unsubscribe link. The "scheduled" one goes after the account is already
// pending deletion (counted as deleted by the email job), so it allows that state.

export const DELETION_CONFIRM_TEMPLATE = 'privacy.deletionConfirm';
export const DELETION_SCHEDULED_TEMPLATE = 'privacy.deletionScheduled';
export const DELETION_CANCELLED_TEMPLATE = 'privacy.deletionCancelled';
export const DELETION_REMINDER_TEMPLATE = 'privacy.deletionReminder';
export const DELETION_FINAL_TEMPLATE = 'privacy.deletionFinal';
export const EXPORT_READY_TEMPLATE = 'privacy.exportReady';
export const EXPORT_FAILED_TEMPLATE = 'privacy.exportFailed';
export const DSR_RECEIVED_TEMPLATE = 'privacy.dsrReceived';
export const DSR_COMPLETED_TEMPLATE = 'privacy.dsrCompleted';
export const DSR_REJECTED_TEMPLATE = 'privacy.dsrRejected';
export const RESTRICTION_APPLIED_TEMPLATE = 'privacy.restrictionApplied';
export const RESTRICTION_LIFTED_TEMPLATE = 'privacy.restrictionLifted';

export const deletionConfirmTemplate = defineEmailTemplate({
  id: DELETION_CONFIRM_TEMPLATE,
  subjectKey: 'accountDeletion.confirm.subject',
  paragraphKeys: [
    'accountDeletion.confirm.intro',
    'accountDeletion.confirm.expiry',
    'accountDeletion.confirm.after',
    'accountDeletion.confirm.notYou',
  ],
  action: { labelKey: 'accountDeletion.confirm.action', urlVar: 'confirmUrl' },
  recipient: 'current',
  security: true,
});

export const deletionScheduledTemplate = defineEmailTemplate({
  id: DELETION_SCHEDULED_TEMPLATE,
  subjectKey: 'accountDeletion.scheduled.subject',
  paragraphKeys: ['accountDeletion.scheduled.intro', 'accountDeletion.scheduled.cancel'],
  action: { labelKey: 'accountDeletion.scheduled.action', urlVar: 'cancelUrl' },
  recipient: 'current',
  security: true,
  allowedAccountStates: ['deleted'],
});

/** After a cancel (S03b): the account is active again. */
export const deletionCancelledTemplate = defineEmailTemplate({
  id: DELETION_CANCELLED_TEMPLATE,
  subjectKey: 'accountDeletion.cancelled.subject',
  paragraphKeys: ['accountDeletion.cancelled.intro', 'accountDeletion.cancelled.notYou'],
  recipient: 'current',
  security: true,
});

/** DELETION_REMINDER_HOURS before the purge (S03c), with a fresh cancel link. */
export const deletionReminderTemplate = defineEmailTemplate({
  id: DELETION_REMINDER_TEMPLATE,
  subjectKey: 'accountDeletion.reminder.subject',
  paragraphKeys: ['accountDeletion.reminder.intro', 'accountDeletion.reminder.cancel'],
  action: { labelKey: 'accountDeletion.reminder.action', urlVar: 'cancelUrl' },
  recipient: 'current',
  allowedAccountStates: ['deleted'],
});

/** After the purge (S03c, A-4): sent to the address read before the account was emptied. */
export const deletionFinalTemplate = defineEmailTemplate({
  id: DELETION_FINAL_TEMPLATE,
  subjectKey: 'accountDeletion.final.subject',
  paragraphKeys: [
    'accountDeletion.final.intro',
    'accountDeletion.final.kept',
    'accountDeletion.final.welcome',
  ],
  recipient: 'current',
  security: true,
  allowedAccountStates: ['deleted'],
});

/** The data export is ready (S04a); allowed while a deletion is pending (A-5). */
export const exportReadyTemplate = defineEmailTemplate({
  id: EXPORT_READY_TEMPLATE,
  subjectKey: 'dataExport.ready.subject',
  paragraphKeys: ['dataExport.ready.intro', 'dataExport.ready.expiry', 'dataExport.ready.notYou'],
  action: { labelKey: 'dataExport.ready.action', urlVar: 'exportUrl' },
  recipient: 'current',
  allowedAccountStates: ['deleted'],
});

/** The export failed after its retries (S04b, D-542): they can ask again at once. */
export const exportFailedTemplate = defineEmailTemplate({
  id: EXPORT_FAILED_TEMPLATE,
  subjectKey: 'dataExport.failed.subject',
  paragraphKeys: ['dataExport.failed.intro', 'dataExport.failed.retry'],
  action: { labelKey: 'dataExport.failed.action', urlVar: 'exportUrl' },
  recipient: 'current',
  allowedAccountStates: ['deleted'],
});

// Data-subject requests (S05a, D-545): received, then decided with the admin's resolution.
const dsrAction = { labelKey: 'dataRequest.received.action', urlVar: 'requestsUrl' } as const;
export const dsrReceivedTemplate = defineEmailTemplate({
  id: DSR_RECEIVED_TEMPLATE,
  subjectKey: 'dataRequest.received.subject',
  paragraphKeys: ['dataRequest.received.intro', 'dataRequest.received.follow'],
  action: dsrAction,
  recipient: 'current',
  allowedAccountStates: ['suspended', 'deleted'],
});
export const dsrCompletedTemplate = defineEmailTemplate({
  id: DSR_COMPLETED_TEMPLATE,
  subjectKey: 'dataRequest.completed.subject',
  paragraphKeys: ['dataRequest.completed.intro', 'dataRequest.completed.answer'],
  action: { labelKey: 'dataRequest.completed.action', urlVar: 'requestsUrl' },
  recipient: 'current',
  allowedAccountStates: ['suspended', 'deleted'],
});
export const dsrRejectedTemplate = defineEmailTemplate({
  id: DSR_REJECTED_TEMPLATE,
  subjectKey: 'dataRequest.rejected.subject',
  paragraphKeys: [
    'dataRequest.rejected.intro',
    'dataRequest.rejected.answer',
    'dataRequest.rejected.next',
  ],
  action: { labelKey: 'dataRequest.rejected.action', urlVar: 'requestsUrl' },
  recipient: 'current',
  allowedAccountStates: ['suspended', 'deleted'],
});

// The processing restriction (S05b): applied with its reason, and lifted.
export const restrictionAppliedTemplate = defineEmailTemplate({
  id: RESTRICTION_APPLIED_TEMPLATE,
  subjectKey: 'processingRestriction.applied.subject',
  paragraphKeys: [
    'processingRestriction.applied.intro',
    'processingRestriction.applied.effect',
    'processingRestriction.applied.question',
  ],
  recipient: 'current',
  allowedAccountStates: ['suspended'],
});
export const restrictionLiftedTemplate = defineEmailTemplate({
  id: RESTRICTION_LIFTED_TEMPLATE,
  subjectKey: 'processingRestriction.lifted.subject',
  paragraphKeys: ['processingRestriction.lifted.intro'],
  recipient: 'current',
  allowedAccountStates: ['suspended'],
});

export const privacyEmailTemplates = [
  restrictionAppliedTemplate,
  restrictionLiftedTemplate,
  dsrReceivedTemplate,
  dsrCompletedTemplate,
  dsrRejectedTemplate,
  exportReadyTemplate,
  exportFailedTemplate,
  deletionReminderTemplate,
  deletionFinalTemplate,
  deletionConfirmTemplate,
  deletionScheduledTemplate,
  deletionCancelledTemplate,
];
