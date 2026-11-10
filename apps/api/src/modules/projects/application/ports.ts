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

  // Section saves (PP1.6-S04).
  /** Takes the project's row lock, then reads it (sections and versions read whole, A-3). */
  lockAndRead(tx: Tx, id: string): Promise<ProjectRecord | null>;
  /** Writes one section's values, the new versions map and the activity time. */
  saveSection(
    tx: Tx,
    id: string,
    section: ProjectSection,
    values: Record<string, unknown>,
    versions: Record<string, number>,
    at: Date,
  ): Promise<void>;
  lastRevisionAt(
    tx: Tx,
    id: string,
    editorId: string,
    section: ProjectSection,
  ): Promise<Date | null>;
  appendRevision(
    tx: Tx,
    revision: {
      id: string;
      projectId: string;
      editorId: string;
      /** A section, or a publishing step (PP1.6-S05). */
      section: ProjectSection | 'publish' | 'visibility' | 'unpublish';
      changedFields: Record<string, { before: unknown; after: unknown }>;
      at: Date;
    },
  ): Promise<void>;

  // Publishing (PP1.6-S05).
  ipAcks(tx: Tx, id: string): Promise<{ visibility: ProjectVisibility; noticeVersion: string }[]>;
  addIpAck(
    tx: Tx,
    ack: {
      id: string;
      projectId: string;
      userId: string;
      visibility: ProjectVisibility;
      noticeVersion: string;
      at: Date;
    },
  ): Promise<void>;
  setPublishState(
    tx: Tx,
    id: string,
    state: {
      status: ProjectStatus;
      visibility?: ProjectVisibility;
      publishedAt?: Date;
      visibilitySetAt?: Date;
    },
    at: Date,
  ): Promise<void>;

  // Archive, delete, restore and purge (PP1.6-S06).
  setDeleted(tx: Tx, id: string, deletedAt: Date | null): Promise<void>;
  /** Everyone on the team (owner only until P1.7). */
  teamIds(tx: Tx, id: string): Promise<string[]>;
  /** Projects deleted before `before`, with their media keys, oldest first. */
  purgeCandidates(before: Date, limit: number): Promise<{ id: string; mediaKeys: string[] }[]>;
  /** Removes the project and everything attached (cascade). */
  purge(id: string): Promise<void>;
}

/** A project under an open report or moderation case is never purged (P1.11 fills it in). */
export interface ModerationHoldQuery {
  hasOpenCase(targetType: 'project', id: string): Promise<boolean>;
}
export const noModerationHolds: ModerationHoldQuery = { hasOpenCase: async () => false };
