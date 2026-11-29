import { defineEmailTemplate } from '../../../shared/infrastructure/email/templates.js';

// Account deletion emails (PP1.12-S03a; PRF-08). Essential account email: the current address,
// verified or not, no unsubscribe link. The "scheduled" one goes after the account is already
// pending deletion (counted as deleted by the email job), so it allows that state.

export const DELETION_CONFIRM_TEMPLATE = 'privacy.deletionConfirm';
export const DELETION_SCHEDULED_TEMPLATE = 'privacy.deletionScheduled';
export const DELETION_CANCELLED_TEMPLATE = 'privacy.deletionCancelled';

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
});

export const deletionScheduledTemplate = defineEmailTemplate({
  id: DELETION_SCHEDULED_TEMPLATE,
  subjectKey: 'accountDeletion.scheduled.subject',
  paragraphKeys: ['accountDeletion.scheduled.intro', 'accountDeletion.scheduled.cancel'],
  action: { labelKey: 'accountDeletion.scheduled.action', urlVar: 'cancelUrl' },
  recipient: 'current',
  allowedAccountStates: ['deleted'],
});

/** After a cancel (S03b): the account is active again. */
export const deletionCancelledTemplate = defineEmailTemplate({
  id: DELETION_CANCELLED_TEMPLATE,
  subjectKey: 'accountDeletion.cancelled.subject',
  paragraphKeys: ['accountDeletion.cancelled.intro', 'accountDeletion.cancelled.notYou'],
  recipient: 'current',
});

export const privacyEmailTemplates = [
  deletionConfirmTemplate,
  deletionScheduledTemplate,
  deletionCancelledTemplate,
];
