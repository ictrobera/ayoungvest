// Models with a user reference that are kept as they are when an account is deleted (PP1.12-S01),
// each with the reason. Every other such model must be claimed by an eraser (S02); the coverage
// test (`coverage.test.ts`) fails otherwise, and since S02d2 nothing is pending. A new table with
// personal data must be added to an eraser or, with a reason the founder approved, here.

export const RETAINED_MODELS: Readonly<Record<string, string>> = {
  AuditEvent: 'Append-only legal record (P1.2, D-251): account IDs only, never altered.',
  Consent:
    'Consent history kept as a legal record (P1.3 commitment, D-j): IDs and versions only, no profile data.',
  AccountDeletion:
    "The deletion's own record, to show the purge ran (D-532): the emptied account's ID, dates and status; no name or email; the cancel link is cleared.",
};
