import type {
  CreateProjectInput,
  MyProjectDto,
  ProjectDto,
  ProjectMediaDto,
  ProjectSection,
  ProjectVisibility,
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

// Publishing (PP1.6-S13, PRJ-06, PRJ-07).

export type PublishInput = { visibility: ProjectVisibility; ipNoticeAcknowledged?: boolean };

/** A draft goes live at the chosen level; Members and Public summary need the IP notice accepted. */
export function publishProject(id: string, body: PublishInput): Promise<ProjectDto> {
  return apiFetch<ProjectDto>(`/projects/${encodeURIComponent(id)}/publish`, {
    method: 'POST',
    body,
  });
}

export function changeVisibility(id: string, body: PublishInput): Promise<ProjectDto> {
  return apiFetch<ProjectDto>(`/projects/${encodeURIComponent(id)}/visibility`, {
    method: 'PUT',
    body,
  });
}

/** Back to a private draft; the chosen level is kept for next time. */
export function unpublishProject(id: string): Promise<ProjectDto> {
  return apiFetch<ProjectDto>(`/projects/${encodeURIComponent(id)}/unpublish`, { method: 'POST' });
}

// The lifecycle (PP1.6-S14): archive, delete with the typed name, restore, and My projects.

/** Every project the member is on, deleted ones included (restorable for 30 days). */
export function listMyProjects(): Promise<MyProjectDto[]> {
  return apiFetch<MyProjectDto[]>('/me/projects');
}

export function archiveProject(id: string, archive: boolean): Promise<ProjectDto> {
  return apiFetch<ProjectDto>(
    `/projects/${encodeURIComponent(id)}/${archive ? 'archive' : 'unarchive'}`,
    {
      method: 'POST',
    },
  );
}

/** The owner types the project name exactly; 422 CONFIRMATION_MISMATCH otherwise. */
export function deleteProject(id: string, confirmTitle: string): Promise<void> {
  return apiFetch<void>(`/projects/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    body: { confirmTitle },
  });
}

/** Within the restore window; 410 RESTORE_EXPIRED after it. */
export function restoreProject(id: string): Promise<ProjectDto> {
  return apiFetch<ProjectDto>(`/projects/${encodeURIComponent(id)}/restore`, { method: 'POST' });
}

// Following a project (PP1.6-S15, NET-04): the same follow routes as people.
const projectFollow = (id: string) => `/follows/project/${encodeURIComponent(id)}`;
export const followProject = (id: string) => apiFetch<void>(projectFollow(id), { method: 'PUT' });
export const unfollowProject = (id: string) =>
  apiFetch<void>(projectFollow(id), { method: 'DELETE' });
