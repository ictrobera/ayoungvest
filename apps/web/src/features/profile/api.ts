import { apiFetch } from '@/shared/api/client';

// Profile calls (PP1.3-S08 onwards). Type-only imports from the shared package (D-200).

/** Up to 10 existing skill names starting like `q` (PP1.3-S03). */
export function searchSkills(q: string, signal?: AbortSignal): Promise<string[]> {
  return apiFetch<string[]>(`/skills?q=${encodeURIComponent(q)}`, signal ? { signal } : {});
}
