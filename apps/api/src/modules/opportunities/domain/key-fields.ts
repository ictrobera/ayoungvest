import { normalizeSourceUrl } from './source-url.js';

// Key fields (PP1.10-S01b, D-422): editing one after verification resets the listing to
// unverified (S03); minor edits (title wording, description, requirements, tags) don't.
// Whitespace and tracking parameters on the source URL aren't changes.

export type KeyFields = {
  deadlineAt: Date | null;
  deadlineTimezone: string | null;
  deadlineDateOnly: boolean;
  isRolling: boolean;
  eligibility: string | null;
  benefits: string | null;
  sourceUrl: string;
  organizationName: string;
};

const text = (value: string | null) => value?.trim() || null;

function sameUrl(a: string, b: string): boolean {
  try {
    return normalizeSourceUrl(a) === normalizeSourceUrl(b);
  } catch {
    return a.trim() === b.trim();
  }
}

export function isKeyFieldChange(before: KeyFields, after: KeyFields): boolean {
  return (
    (before.deadlineAt?.getTime() ?? null) !== (after.deadlineAt?.getTime() ?? null) ||
    before.deadlineTimezone !== after.deadlineTimezone ||
    before.deadlineDateOnly !== after.deadlineDateOnly ||
    before.isRolling !== after.isRolling ||
    text(before.eligibility) !== text(after.eligibility) ||
    text(before.benefits) !== text(after.benefits) ||
    text(before.organizationName) !== text(after.organizationName) ||
    !sameUrl(before.sourceUrl, after.sourceUrl)
  );
}
