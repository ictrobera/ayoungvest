import type { CreateProjectInput, ProjectSection } from '@ayoungvest/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { createProject, getProject, saveSection } from './api';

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
    mutationFn: (body: { expectedVersion: number; fields: Record<string, unknown> }) =>
      saveSection(id, section, { ...body, checkpoint: true }),
    onSuccess: (project) => queryClient.setQueryData(keys.projects.detail(id), project),
  });
}
