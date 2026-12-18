import { defineEmailTemplate } from '../../../shared/infrastructure/email/templates.js';
import {
  PASSWORD_CHANGED_TEMPLATE,
  RESET_PASSWORD_TEMPLATE,
  SIGNUP_EXISTING_TEMPLATE,
  VERIFY_EMAIL_TEMPLATE,
} from '../application/handlers.js';

// Account emails (PP1.1-S04, S07, S08, T11; copy approved in D-231, D-241 and D-243). All are about account
// security, so they go to the account's current address, verified or not, and have no unsubscribe
// link (essential email, COM-03).

export const verifyEmailTemplate = defineEmailTemplate({
  id: VERIFY_EMAIL_TEMPLATE,
  subjectKey: 'verifyEmail.subject',
  paragraphKeys: ['verifyEmail.intro', 'verifyEmail.expiry'],
  action: { labelKey: 'verifyEmail.action', urlVar: 'verifyUrl' },
  recipient: 'current',
  security: true,
});

/** One "Sign in" button; the sign-in page links to password reset (D-231). */
export const signUpExistingAccountTemplate = defineEmailTemplate({
  id: SIGNUP_EXISTING_TEMPLATE,
  subjectKey: 'signUpExistingAccount.subject',
  paragraphKeys: ['signUpExistingAccount.intro', 'signUpExistingAccount.signIn'],
  action: { labelKey: 'signUpExistingAccount.action', urlVar: 'signInUrl' },
  recipient: 'current',
  security: true,
});

/**
 * Password reset (PP1.1-S07, copy D-241). Suspended and banned accounts get it too (banned counts
 * as suspended for email): the password may change, but sign-in still refuses a ban (D-235).
 */
export const resetPasswordTemplate = defineEmailTemplate({
  id: RESET_PASSWORD_TEMPLATE,
  subjectKey: 'resetPassword.subject',
  paragraphKeys: [
    'resetPassword.intro',
    'resetPassword.expiry',
    'resetPassword.signOutNote',
    'resetPassword.unchanged',
  ],
  action: { labelKey: 'resetPassword.action', urlVar: 'resetUrl' },
  recipient: 'current',
  security: true,
  allowedAccountStates: ['suspended'],
});

/** After a reset or a change (D-243). Like the reset email, it reaches suspended and banned accounts. */
export const passwordChangedTemplate = defineEmailTemplate({
  id: PASSWORD_CHANGED_TEMPLATE,
  subjectKey: 'passwordChanged.subject',
  paragraphKeys: ['passwordChanged.intro', 'passwordChanged.ifYou', 'passwordChanged.ifNot'],
  action: { labelKey: 'passwordChanged.action', urlVar: 'forgotUrl' },
  recipient: 'current',
  security: true,
  allowedAccountStates: ['suspended'],
});

export const identityEmailTemplates = [
  verifyEmailTemplate,
  signUpExistingAccountTemplate,
  resetPasswordTemplate,
  passwordChangedTemplate,
];
