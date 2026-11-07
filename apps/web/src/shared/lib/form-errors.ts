import type { FieldValues, Path, UseFormReturn } from 'react-hook-form';

import { isApiError } from '@/shared/api/api-error';

// Server field errors into a form (PP1.1-S10, UI-05). A 422 carries `details.fieldErrors`
// (`{ field: ['CODE', ...] }`); each known field gets its first code as the error message, which
// the page translates. Entered values are never cleared. Returns true when a field matched, so the
// caller can skip a form-level message.

export function applyServerErrors<T extends FieldValues>(
  form: Pick<UseFormReturn<T>, 'setError' | 'getValues'>,
  error: unknown,
): boolean {
  if (!isApiError(error)) return false;
  const fieldErrors = error.details?.fieldErrors;
  if (typeof fieldErrors !== 'object' || fieldErrors === null) return false;
  const values = form.getValues() as Record<string, unknown>;
  let matched = false;
  for (const [field, codes] of Object.entries(fieldErrors as Record<string, unknown>)) {
    if (!(field in values) || !Array.isArray(codes) || typeof codes[0] !== 'string') continue;
    form.setError(field as Path<T>, { type: 'server', message: codes[0] });
    matched = true;
  }
  return matched;
}
