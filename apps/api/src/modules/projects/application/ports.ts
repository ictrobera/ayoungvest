import type {
  ProjectSection,
  ProjectStatus,
  ProjectVisibility,
  ReportReason,
} from '@ayoungvest/shared';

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
  coverMediaId: string | null;
  /** Team settings (PP1.7): the "Accepting join requests" switch and an admin's cap override. */
  acceptingJoinRequests: boolean;
  teamCapOverride: number | null;
  /** The owner keeps the project out of featured picks (PP1.8-S12, S19). */
  featureOptOut: boolean;
  /** In display order (PP1.6-S07). */
  media: MediaRecord[];
};

export type MediaRecord = {
  id: string;
  kind: 'image' | 'document';
  storageKey: string;
  filename: string;
  mime: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  position: number;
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

/** One team membership of a user (PP1.7-S01, PRF-03). */
export type TeamMembership = {
  projectId: string;
  permission: Permission;
  roleTitle: string | null;
  contribution: string | null;
  hiddenOnProfile: boolean;
  joinedAt: Date;
};

export interface ProjectRepository {
  create(tx: Tx, project: NewProject): Promise<void>;
  /** Removed projects count as missing unless `includeRemoved` (D-465). */
  find(id: string, includeRemoved?: boolean): Promise<ProjectRecord | null>;
  /** The viewer's team permission on each of these projects. */
  memberships(userId: string, projectIds: readonly string[]): Promise<Map<string, Permission>>;
  /** Projects among these with a pending invitation for the user sent after `since` (PP1.7). */
  openInvitations(userId: string, projectIds: readonly string[], since: Date): Promise<Set<string>>;
  /** The team of a project, oldest member first. */
  members(projectId: string): Promise<{ userId: string; permission: Permission }[]>;
  /** The user's memberships on projects that aren't deleted, newest first. */
  teamOf(userId: string): Promise<TeamMembership[]>;
  /** Projects the user is on the team of, newest activity first. */
  listMine(userId: string, status?: ProjectStatus): Promise<MyProject[]>;
  /** For the visibility check in bulk: the facts the policy needs. */
  facts(ids: readonly string[]): Promise<ProjectRecord[]>;

  // Section saves (PP1.6-S04).
  /** Takes the project's row lock, then reads it (sections and versions read whole, A-3). */
  lockAndRead(tx: Tx, id: string, includeRemoved?: boolean): Promise<ProjectRecord | null>;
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
      section:
        | ProjectSection
        | 'publish'
        | 'visibility'
        | 'unpublish'
        | 'media'
        | 'team_settings'
        | 'team';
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
  /** D-h, A-8: a platform admin's cap override (null: back to TEAM_CAP). */
  setTeamCap(tx: Tx, id: string, cap: number | null): Promise<void>;
  /** Everyone on the team (owner only until P1.7). */
  teamIds(tx: Tx, id: string): Promise<string[]>;
  /** Projects deleted before `before`, with their media keys, oldest first. */
  purgeCandidates(before: Date, limit: number): Promise<{ id: string; mediaKeys: string[] }[]>;
  /** Removes the project and everything attached (cascade). */
  purge(id: string): Promise<void>;

  // Media (PP1.6-S07).
  addMedia(
    tx: Tx,
    media: MediaRecord & { projectId: string; uploadedBy: string; at: Date },
  ): Promise<void>;
  deleteMedia(tx: Tx, mediaId: string): Promise<void>;
  /** Positions 0, 1, 2… in the order given. */
  orderMedia(tx: Tx, mediaIds: readonly string[]): Promise<void>;
  setCover(tx: Tx, id: string, mediaId: string | null): Promise<void>;
}

/** An English label of a vocabulary code (PP1.6-S08, A-9). */
export type LabelLookup = (group: 'sectors' | 'projectStages', code: string) => string;

/** A file as received, its kind judged by its first bytes (PP1.6-S07). */
export type MediaUpload = {
  buffer: Buffer;
  kind: 'jpeg' | 'png' | 'webp' | 'pdf' | 'zip';
  filename: string;
};

/** Re-encodes a project image (PP1.6-S07). */
export interface ProjectImageProcessor {
  processImage(input: Buffer): Promise<{ body: Buffer; width: number; height: number }>;
}

/** The MIME type of an allowed document, judged by its bytes; null when refused (A-8). */
export interface DocumentInspector {
  documentType(bytes: Buffer, kind: 'pdf' | 'zip'): string | null;
  /**
   * An Office file's real unpacked size (PP1.14-S03, D-596): `too_large` past the limit,
   * `refused` for too many entries or entries that can't be measured (encrypted, Zip64, broken).
   */
  unpackedCheck(zip: Buffer): Promise<'ok' | 'too_large' | 'refused'>;
}

/** A project under an open report or moderation case is never purged (P1.11 fills it in). */
export interface ModerationHoldQuery {
  hasOpenCase(targetType: 'project', id: string): Promise<boolean>;
}
export const noModerationHolds: ModerationHoldQuery = { hasOpenCase: async () => false };

/** The reason and action behind the team's notice (PP1.11-S02c); provided by moderation. */
export interface ProjectNotices {
  latest(
    targetType: 'project',
    ids: readonly string[],
  ): Promise<Map<string, { reasonCode: ReportReason | null; actionId: string }>>;
}
