import { defineEmailTemplate } from '../../../shared/infrastructure/email/templates.js';
import { SIGNUP_EXISTING_TEMPLATE, VERIFY_EMAIL_TEMPLATE } from '../application/handlers.js';

// Sign-up emails (PP1.1-S04, T11; copy approved in D-231). Both are about account security, so
// they go to the account's current address, verified or not, and have no unsubscribe link
// (essential email, COM-03).

export const verifyEmailTemplate = defineEmailTemplate({
  id: VERIFY_EMAIL_TEMPLATE,
  subjectKey: 'verifyEmail.subject',
  paragraphKeys: ['verifyEmail.intro', 'verifyEmail.expiry'],
  action: { labelKey: 'verifyEmail.action', urlVar: 'verifyUrl' },
  recipient: 'current',
});

/** One "Sign in" button; the sign-in page links to password reset (D-231). */
export const signUpExistingAccountTemplate = defineEmailTemplate({
  id: SIGNUP_EXISTING_TEMPLATE,
  subjectKey: 'signUpExistingAccount.subject',
  paragraphKeys: ['signUpExistingAccount.intro', 'signUpExistingAccount.signIn'],
  action: { labelKey: 'signUpExistingAccount.action', urlVar: 'signInUrl' },
  recipient: 'current',
});

export const identityEmailTemplates = [verifyEmailTemplate, signUpExistingAccountTemplate];
