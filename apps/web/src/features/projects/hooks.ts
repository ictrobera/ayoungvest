import type {
  CreateProjectInput,
  ProjectDto,
  ProjectSection,
  ProjectSummaryDto,
  RemovedProjectDto,
} from '@ayoungvest/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { createProject, getMediaUrl, getProject, listMyProjects, saveSection } from './api';

import { keys } from '@/shared/api/keys';

// Project queries (PP1.6-S09).

/** A project by ID; a 404 or 403 is an answer, not worth retrying. */
export function useProject(id: string) {
  return useQuery({
    queryKey: keys.projects.detail(id),
    queryFn: () => getProject(id),
    retry: false,
  });
}

/** The project page: the full project, or the summary a visitor of a Public summary project gets. */
export function useProjectView(id: string) {
  return useQuery({
    queryKey: keys.projects.detail(id),
    queryFn: () => getProject(id) as Promise<ProjectDto | ProjectSummaryDto | RemovedProjectDto>,
    retry: false,
  });
}

export function useCreateProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateProjectInput) => createProject(input),
    onSuccess: (project) => queryClient.setQueryData(keys.projects.detail(project.id), project),
  });
}

/** Saves a section; the answer replaces the cached project, with the new versions. */
export function useSaveSection(id: string, section: ProjectSection) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      keepalive,
      ...body
    }: {
      expectedVersion: number;
      fields: Record<string, unknown>;
      /** Manual saves, leaving a section or the page: always in the history (A-6). */
      checkpoint: boolean;
      keepalive?: boolean;
    }) => saveSection(id, section, body, keepalive),
    // Sent even when the browser says it's offline: the failure shows the offline status and the
    // editor retries when the connection returns (instead of a silent pause, PP1.6-S11).
    networkMode: 'always',
    onSuccess: (project) => queryClient.setQueryData(keys.projects.detail(id), project),
  });
}

/** A file's 10-minute link, fetched again after 5 minutes (PP1.6-S12). */
export function useMediaUrl(id: string, mediaId: string) {
  return useQuery({
    // Outside the project's key, so a file change doesn't fetch every link again.
    queryKey: ['projects', 'media-url', id, mediaId] as const,
    queryFn: () => getMediaUrl(id, mediaId),
    staleTime: 5 * 60_000,
    refetchInterval: 5 * 60_000,
    retry: false,
  });
}

/** A file change, then the project again (its file list and cover). */
export function useMediaChange<T>(id: string, run: (input: T) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.projects.detail(id) }),
  });
}

/** Publish, change visibility or unpublish; the answer replaces the cached project (S13). */
export function useProjectChange<T>(id: string, run: (input: T) => Promise<ProjectDto>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: (project) => queryClient.setQueryData(keys.projects.detail(id), project),
  });
}

export function useMyProjects() {
  return useQuery({ queryKey: keys.projects.mine(), queryFn: listMyProjects });
}

/** A lifecycle step; My projects and the project are fetched again afterwards (S14). */
export function useLifecycle<T>(id: string, run: (input: T) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: keys.projects.mine() });
      await queryClient.invalidateQueries({ queryKey: keys.projects.detail(id) });
    },
  });
}
