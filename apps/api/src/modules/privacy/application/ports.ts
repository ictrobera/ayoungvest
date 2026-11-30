import type { Tx } from '../../../shared/application/ports.js';

// The privacy ports (PP1.12-S01; PRF-08, PRF-09; D-c, D-d, D-e, D-g). Each module that holds personal
// data registers an eraser and an exporter for the models it owns (S02), so privacy never imports
// module internals. Erasers are idempotent and resumable: the purge may run a module again after a
// failure. The coverage test checks that every model with a user reference is claimed here or
// listed as retained.

/** What the deletion screen shows before confirming (D-c, D-d): counts and the items to choose. */
export type ErasePreview = {
  module: string;
  /** e.g. { posts: 12, comments: 40 } — what will be deleted. */
  deleted: Record<string, number>;
  /** e.g. { sharedProjectUpdates: 3 } — what stays as "Former member" unless chosen. */
  kept: Record<string, number>;
  /** Solo projects (deleted with everything attached), listed by title for the screen. */
  soloProjects?: { id: string; title: string }[];
};

export type EraseOptions = {
  /** The person's pseudonymous ID, for records that are kept (A-3). */
  pseudonym: string;
  /** Shared-project updates the person chose to delete (D-d). */
  selectedUpdateIds: readonly string[];
  now: Date;
};

export interface PersonalDataEraser {
  /** The models this eraser covers (Prisma model names; the coverage test reads them). */
  readonly models: readonly string[];
  /** Earlier modules run first (e.g. projects transfer before content is removed). */
  readonly order: number;
  plan(userId: string): Promise<ErasePreview>;
  erase(tx: Tx, userId: string, options: EraseOptions): Promise<void>;
}

/** One file in the export (D-g): JSON for everything, CSV for the main tables, the person's media. */
export type ExportPart = {
  json: Record<string, unknown>;
  csv: { name: string; rows: Record<string, string | number | boolean | null>[] }[];
  files: { path: string; bucket: 'public' | 'private'; key: string }[];
};

export interface PersonalDataExporter {
  readonly module: string;
  /** Only the person's own data; others appear as the display name they saw (D-g). */
  export(userId: string): Promise<ExportPart>;
}
