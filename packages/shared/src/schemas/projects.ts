import { z } from 'zod';

import { limits } from '../constants/limits.js';
import { isValidCode, type VocabKind } from '../vocab/index.js';

import type { ModerationNoticeDto } from './moderation.js';

// Project contracts (PP1.6-S01, PRJ-01–07, PRJ-14, PRJ-15, D-295, D-296). Drafts are always
// private; a visibility level is chosen when publishing. Edits are saved one section at a time,
// each with the version it started from, so two editors can't overwrite each other unseen.

const p = limits.project;
const limit = (name: string, max: number) => `limit:${name}:${max}`;
const code = (kind: VocabKind) =>
  z.string().refine((value) => isValidCode(kind, value), 'VOCAB_INVALID');
const codes = (kind: VocabKind, max: number, name: string) =>
  z
    .array(code(kind))
    .max(max, limit(name, max))
    .refine((list) => new Set(list).size === list.length, 'DUPLICATE');
const required = (max: number) => z.string().trim().min(1, 'REQUIRED').max(max, 'TOO_LONG');
/** Optional text: trimmed; empty means "clear it" (null). */
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, 'TOO_LONG')
    .transform((value) => value || null)
    .nullable();
const httpUrl = z
  .string()
  .trim()
  .max(p.links.urlMax, 'TOO_LONG')
  .refine(
    (value) => /^https?:\/\/[^\s/?#.]+(\.[^\s/?#.]+)*(:\d+)?([/?#]\S*)?$/i.test(value),
    'URL_INVALID',
  );

/** PRJ-06: who may see a published project. Drafts are private whatever is stored here. */
export const PROJECT_VISIBILITIES = ['public_summary', 'members', 'invited', 'private'] as const;
export type ProjectVisibility = (typeof PROJECT_VISIBILITIES)[number];
export const PROJECT_STATUSES = ['draft', 'published', 'archived'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

/** The sections saved on their own, each with its own version (D-g, D-295 A-3). */
export const PROJECT_SECTIONS = [
  'basics',
  'details',
  'location',
  'tags',
  'skills',
  'links',
] as const;
export type ProjectSection = (typeof PROJECT_SECTIONS)[number];

const sectors = z
  .array(code('sectors'))
  .max(p.extraSectorsMax, limit('sectors', p.extraSectorsMax))
  .refine((list) => new Set(list).size === list.length, 'DUPLICATE');

/** PRJ-01: the required fields; the project starts as a private draft. */
export const createProjectSchema = z
  .object({
    title: required(p.titleMax),
    summary: required(p.summaryMax),
    type: code('projectTypes'),
    stage: code('projectStages'),
    primarySector: code('sectors'),
  })
  .strict();
export type CreateProjectInput = z.input<typeof createProjectSchema>;

const expectedVersion = z.number().int().min(0);

/** One schema per section; the server checks merged values again (e.g. extra vs primary sector). */
export const projectSectionSchemas = {
  basics: createProjectSchema
    .extend({ extraSectors: sectors.default([]) })
    .refine((v) => !v.extraSectors.includes(v.primarySector), {
      path: ['extraSectors'],
      message: 'DUPLICATE',
    }),
  details: z
    .object({
      problem: text(p.longTextMax),
      solution: text(p.longTextMax),
      targetUsers: text(p.longTextMax),
      evidence: text(p.evidenceMax),
    })
    .partial()
    .strict(),
  location: z
    .object({ countryCode: code('countries').nullable(), city: text(p.cityMax) })
    .partial()
    .strict(),
  tags: z
    .object({
      supportNeeded: codes('supportNeeded', p.supportNeededMax, 'supportNeeded'),
      impactTags: codes('impactTags', p.impactTagsMax, 'impactTags'),
    })
    .partial()
    .strict(),
  skills: z
    .object({
      skills: z
        .array(z.string().trim().min(1, 'REQUIRED').max(limits.profile.skills.nameMax, 'TOO_LONG'))
        .max(p.skillsMax, limit('skills', p.skillsMax)),
    })
    .strict(),
  links: z
    .object({
      links: z
        .array(
          z.object({
            label: z.string().trim().min(1, 'REQUIRED').max(p.links.labelMax, 'TOO_LONG'),
            url: httpUrl,
          }),
        )
        .max(p.links.max, limit('links', p.links.max)),
    })
    .strict(),
} as const satisfies Record<ProjectSection, z.ZodType>;

/** `PATCH /projects/:id/sections/:section` body: the fields and the version the edit began from. */
export const sectionUpdateSchema = z
  .object({
    expectedVersion,
    fields: z.unknown(),
    /** Manual save, leaving a section or the page: always recorded in the history (A-6). */
    checkpoint: z.boolean().optional(),
  })
  .strict();

/** PRJ-06, PRJ-07: publishing needs a chosen level; Members and Public summary need the IP ack. */
export const publishSchema = z
  .object({
    visibility: z.enum(PROJECT_VISIBILITIES),
    ipNoticeAcknowledged: z.boolean().optional(),
  })
  .strict();

// What viewers get (PRJ-06): the full project for the team and allowed members, a summary for
// visitors of public-summary projects, and no fields at all when it is private to them (D-b).
// No badges, prices, valuations or offers (PRJ-14, PRJ-15): an allow-list test guards this.

export type ProjectSummaryDto = {
  access: 'summary';
  id: string;
  title: string;
  summary: string;
  type: string;
  stage: string;
  primarySector: string;
  extraSectors: string[];
  countryCode: string | null;
  city: string | null;
  supportNeeded: string[];
  /** `former`: the owner's account was deleted (an archived shared project, PP1.12-S02c2). */
  owner: { id: string; displayName: string; former?: boolean };
  coverUrl: string | null;
  /** Its 10-minute link: `GET /projects/:id/media/:mediaId/url` (PP1.6-S07). */
  coverMediaId: string | null;
  status: ProjectStatus;
  publishedAt: string | null;
};

export type ProjectDto = Omit<ProjectSummaryDto, 'access'> & {
  access: 'full';
  visibility: ProjectVisibility;
  problem: string | null;
  solution: string | null;
  targetUsers: string | null;
  evidence: string | null;
  impactTags: string[];
  skills: string[];
  links: { label: string; url: string }[];
  media: ProjectMediaDto[];
  /** Whether the signed-in viewer follows the project (PP1.6-S15). */
  following?: boolean;
  /** For editors only: the version of each section (D-295 A-3). */
  sectionVersions?: Record<ProjectSection, number>;
  /** For editors only: kept out of featured picks by the owner (PP1.8-S19). */
  featureOptOut?: boolean;
  /** D-g: whether the team takes join requests now (PP1.7-S08). */
  acceptingJoinRequests: boolean;
  /** The viewer's team permission, for teammates only (PP1.7-S08). */
  myPermission?: 'owner' | 'admin' | 'editor' | 'member';
  /** For the team, on a project moderators hid (PP1.11-S02c, D-459). */
  moderation?: ModerationNoticeDto;
};

/**
 * What the team gets for a project moderators removed (D-459, D-465, D-466): its title and the
 * notice, nothing else. Everyone else gets "not found".
 */
export type RemovedProjectDto = {
  access: 'removed';
  id: string;
  title: string;
  moderation: ModerationNoticeDto;
};

/** A row of My projects (`GET /me/projects`, PP1.6-S03, S14). */
export type MyProjectDto = {
  id: string;
  title: string;
  status: ProjectStatus;
  visibility: ProjectVisibility;
  updatedAt: string;
  deleted: boolean;
  /** For deleted projects: the end of the restore window. */
  restoreUntil: string | null;
};

/** A project file, without its link (PP1.6-S07). */
export type ProjectMediaDto = {
  id: string;
  kind: 'image' | 'document';
  filename: string;
  mime: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  position: number;
};

/** A signed-in member without access: nothing about the project, not even its title. */
export type ProjectPrivateDto = { access: 'private' };

/** Link previews for published public-summary projects (D-f). */
export type ProjectMetaDto = {
  indexable: boolean;
  title: string | null;
  summary: string | null;
  primarySector: string | null;
  stage: string | null;
  imageUrl: string | null;
};
