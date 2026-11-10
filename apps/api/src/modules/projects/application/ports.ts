import type { ProjectSection, ProjectStatus, ProjectVisibility } from '@ayoungvest/shared';

import type { Tx } from '../../../shared/application/ports.js';
import type { Permission } from '../domain/project.policy.js';

// Ports of the projects module (PP1.6-S03).

export type ProjectRecord = {
  id: string;
  ownerId: string;
  ownerName: string;
  title: string;
  summary: string;
  type: string;
  stage: string;
  primarySector: string;
  extraSectors: string[];
  status: ProjectStatus;
  visibility: ProjectVisibility;
  problem: string | null;
  solution: string | null;
  targetUsers: string | null;
  evidence: string | null;
  countryCode: string | null;
  city: string | null;
  supportNeeded: string[];
  impactTags: string[];
  skills: string[];
  links: { label: string; url: string }[];
  publishedAt: Date | null;
  deletedAt: Date | null;
  moderationStatus: 'visible' | 'hidden' | 'removed';
  sectionVersions: Partial<Record<ProjectSection, number>>;
};

export type NewProject = {
  id: string;
  ownerId: string;
  title: string;
  summary: string;
  type: string;
  stage: string;
  primarySector: string;
  at: Date;
  revisionId: string;
};

export type MyProject = {
  id: string;
  title: string;
  status: ProjectStatus;
  visibility: ProjectVisibility;
  updatedAt: Date;
  deletedAt: Date | null;
};

export interface ProjectRepository {
  create(tx: Tx, project: NewProject): Promise<void>;
  find(id: string): Promise<ProjectRecord | null>;
  /** The viewer's team permission on each of these projects. */
  memberships(userId: string, projectIds: readonly string[]): Promise<Map<string, Permission>>;
  /** Projects the user is on the team of, newest activity first. */
  listMine(userId: string, status?: ProjectStatus): Promise<MyProject[]>;
  /** For the visibility check in bulk: the facts the policy needs. */
  facts(ids: readonly string[]): Promise<ProjectRecord[]>;
}
