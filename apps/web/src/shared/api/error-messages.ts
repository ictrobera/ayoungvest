import { ErrorCode } from '@ayoungvest/shared';

import { isApiError } from './api-error';

// Error code → translated message (PM0.3-S07, UI-03, C-7). Users never see codes: unknown codes
// and non-API errors get the general message.

export type ErrorMessage = { key: string; values?: Record<string, number> };

const KNOWN = new Set<string>([...Object.values(ErrorCode), 'NETWORK_ERROR', 'OFFLINE']);

export function errorMessage(error: unknown): ErrorMessage {
  if (!isApiError(error) || !KNOWN.has(error.code)) return { key: 'errors:INTERNAL_ERROR' };
  // Rate limits with a wait time: "…try again in 30 seconds" (search has its own wording, S02).
  if (
    (error.code === ErrorCode.RATE_LIMITED || error.code === ErrorCode.SEARCH_RATE_LIMITED) &&
    error.retryAfterSec !== undefined
  ) {
    return { key: `errors:${error.code}_RETRY`, values: { count: error.retryAfterSec } };
  }
  // Numeric details fill the message's values, e.g. TEAM_FULL's {{cap}} (PP1.7-S08).
  const numbers = Object.entries(error.details ?? {}).filter(
    (entry): entry is [string, number] => typeof entry[1] === 'number',
  );
  return numbers.length > 0
    ? { key: `errors:${error.code}`, values: Object.fromEntries(numbers) }
    : { key: `errors:${error.code}` };
}

/** The translation key for an error (spec name; see `errorMessage` for interpolation values). */
export const errorMessageKey = (error: unknown): string => errorMessage(error).key;
