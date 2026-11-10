import type {
  CreateProjectInput,
  ProjectDto,
  ProjectMediaDto,
  ProjectSection,
} from '@ayoungvest/shared';

import { apiFetch, uploadFile } from '@/shared/api/client';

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

// Files (PP1.6-S12, PRJ-04).

/** A link to one file, valid for 10 minutes. */
export function getMediaUrl(
  id: string,
  mediaId: string,
): Promise<{ url: string; expiresAt: string }> {
  return apiFetch(`/projects/${encodeURIComponent(id)}/media/${encodeURIComponent(mediaId)}/url`);
}

export function uploadMedia(id: string, file: File, onProgress: (fraction: number) => void) {
  return uploadFile<ProjectMediaDto>(`/projects/${encodeURIComponent(id)}/media`, file, onProgress);
}

export function deleteMedia(id: string, mediaId: string): Promise<void> {
  return apiFetch<void>(
    `/projects/${encodeURIComponent(id)}/media/${encodeURIComponent(mediaId)}`,
    { method: 'DELETE' },
  );
}

/** Every file of the project, in the new order. */
export function orderMedia(id: string, mediaIds: string[]): Promise<void> {
  return apiFetch<void>(`/projects/${encodeURIComponent(id)}/media/order`, {
    method: 'PUT',
    body: { mediaIds },
  });
}

export function setCover(id: string, mediaId: string | null): Promise<void> {
  return apiFetch<void>(`/projects/${encodeURIComponent(id)}/cover`, {
    method: 'PUT',
    body: { mediaId },
  });
}
