import type { CreateProjectInput, ProjectDto, ProjectSection } from '@ayoungvest/shared';

import { apiFetch } from '@/shared/api/client';

// Project calls (PP1.6-S09). Type-only imports from the shared package (D-200).

/** A new private draft with the required fields (PRJ-01). */
export function createProject(input: CreateProjectInput): Promise<ProjectDto> {
  return apiFetch<ProjectDto>('/projects', { method: 'POST', body: input });
}

/** The project as the viewer may see it; editors also get `sectionVersions`. */
export function getProject(id: string): Promise<ProjectDto> {
  return apiFetch<ProjectDto>(`/projects/${encodeURIComponent(id)}`);
}

/** Saves one section from the version it was loaded at; 409 EDIT_CONFLICT when it moved on. */
export function saveSection(
  id: string,
  section: ProjectSection,
  body: { expectedVersion: number; fields: Record<string, unknown>; checkpoint?: boolean },
  keepalive = false,
): Promise<ProjectDto> {
  return apiFetch<ProjectDto>(`/projects/${encodeURIComponent(id)}/sections/${section}`, {
    method: 'PATCH',
    body,
    keepalive,
  });
}
