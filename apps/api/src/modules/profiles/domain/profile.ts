// Profile rules (PP1.3-S02, PRF-01, PRF-02).

export type ProfileVisibility = 'public' | 'members';
export type OwnerStatus = 'active' | 'suspended' | 'banned' | 'pending_deletion' | 'deleted';

/**
 * The key two skill names share when they mean the same: NFKC (full-width and compatibility
 * forms), lowercase, trimmed, inner whitespace collapsed. Leaves Ethiopic and other scripts intact.
 */
export function normalizeSkillName(name: string): string {
  return name.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu, ' ');
}

const YEAR_MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** True for a Gregorian "YYYY-MM" between 1900-01 and 2100-12 (entry dates, D-256 A-10). */
export function isYearMonth(value: string): boolean {
  const match = YEAR_MONTH.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  return year >= 1900 && year <= 2100;
}

/** "YYYY-MM" values compare correctly as strings; an entry must not end before it starts. */
export const isOrderedRange = (start: string, end: string): boolean => start <= end;
