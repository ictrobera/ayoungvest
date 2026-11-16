// Identity domain events (PP1.1-S04), stored in the outbox. Payloads carry the user ID only: the
// verification token is created by the handler, so no raw token is ever stored (design note).
declare module '../../../shared/application/events.js' {
  interface DomainEventMap {
    /** A new account was created; send its first verification email. */
    UserSignedUp: { userId: string };
    /** Sign-up again with an unverified email: replace the verification link. */
    VerificationRequested: { userId: string };
    /** Sign-up with an email that already has a verified account: tell its owner (A-5). */
    SignUpAttemptedOnExistingAccount: { userId: string };
    /** Forgot password (PP1.1-S07): replace any unused reset link with a new one and email it. */
    PasswordResetRequested: { userId: string };
    /** The password was reset or changed (S07, S08): tell the account owner (D-243). */
    PasswordChanged: { userId: string };
    /** The email was confirmed (PP1.9-S02): the profile may now be found in search. */
    EmailVerified: { userId: string };
  }
}

export {};
