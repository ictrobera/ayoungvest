import {
  CHECK_METHODS,
  opportunityFieldsSchema,
  opportunitySourceSchema,
  type CheckMethod,
  type OpportunityFields,
} from '@ayoungvest/shared';

import type { Actor } from '../../../shared/domain/actor.js';
import type { Clock } from '../../../shared/domain/clock.js';
import { toUtcInstant } from '../domain/deadline.js';
import { checkPublish } from '../domain/publish-rules.js';
import { normalizeSourceUrl } from '../domain/source-url.js';

import type { CurationService } from './curation.service.js';
import type { ListingLifecycleService } from './listing-lifecycle.service.js';
import type { SourceData, SourcesService } from './sources.service.js';
import type { VerificationService } from './verification.service.js';

// The seed import (PP1.10-S05a; A-5, C-6, LEG-05, OPP-01; D-422 A-6, D-430). Rows come from the
// two templates (docs/runbooks/opportunity-seed-guide.md). Every row goes through the same rules as
// the curation API, and the dry run reports every problem, row by row, before anything is saved.
// Sources first: a source already registered under the same name is reused. A listing needs a
// registered or imported source that permits use and matches its URL, an open deadline (or
// rolling), and a source URL no other open or draft listing (or earlier row) uses. A row marked
// verified without a check method and note is imported unverified (A-6). With --commit each
// valid row is created, published and, when verified, verified, as the given curator.

export type Row = Record<string, string>;
export type Problem = { row: number; file: 'sources' | 'listings'; message: string };

export type ImportPlan = {
  sources: { row: number; data: SourceData; existingId: string | null }[];
  listings: {
    row: number;
    /** The source as named in the file (resolved at commit when imported in the same run). */
    sourceName: string;
    fields: OpportunityFields;
    verify: { method: CheckMethod; note: string } | null;
    lastCheckedAt: Date | null;
  }[];
  errors: Problem[];
  warnings: Problem[];
};

export interface ImportLookup {
  /** Registered sources by lowercase name, with their domains and permitted use. */
  sources(): Promise<Map<string, { id: string } & Pick<SourceData, 'domains' | 'permittedUse'>>>;
  /** Normalized source URLs of open and draft listings. */
  usedUrls(): Promise<Set<string>>;
}

const list = (value: string | undefined) =>
  (value ?? '')
    .split('|')
    .map((part) => part.trim())
    .filter(Boolean);
const text = (value: string | undefined) => (value ?? '').trim() || null;
const CAMEL: Record<string, string> = {
  eligible_geography: 'eligibleGeography',
  application_url: 'applicationUrl',
  publication_date: 'publicationDate',
};

function issues(error: { issues: { path: PropertyKey[]; message: string }[] }) {
  return error.issues.map((i) => `${i.path.join('.') || 'row'}: ${i.message}`);
}

export async function planImport(
  input: { sources: Row[]; listings: Row[] },
  lookup: ImportLookup,
  now: Date,
): Promise<ImportPlan> {
  const plan: ImportPlan = { sources: [], listings: [], errors: [], warnings: [] };
  const known = await lookup.sources();
  // Row numbers as in a spreadsheet: the header is row 1.
  input.sources.forEach((raw, index) => {
    const row = index + 2;
    const parsed = opportunitySourceSchema.safeParse({
      name: raw.source_name ?? '',
      domains: list(raw.domains),
      permittedUse: raw.permitted_use?.trim(),
      termsUrl: text(raw.terms_url),
      termsNote: text(raw.terms_note),
      termsCheckedAt: text(raw.terms_checked_at),
    });
    if (!parsed.success) {
      for (const message of issues(parsed.error))
        plan.errors.push({ row, file: 'sources', message });
      return;
    }
    const key = parsed.data.name.toLowerCase();
    const existing = known.get(key);
    plan.sources.push({ row, data: parsed.data, existingId: existing?.id ?? null });
    if (existing) {
      plan.warnings.push({ row, file: 'sources', message: 'already registered: reused as it is' });
    } else {
      known.set(key, {
        id: '',
        domains: parsed.data.domains,
        permittedUse: parsed.data.permittedUse,
      });
    }
  });

  const used = await lookup.usedUrls();
  input.listings.forEach((raw, index) => {
    const row = index + 2;
    const error = (message: string) => plan.errors.push({ row, file: 'listings', message });
    const source = known.get((raw.source_name ?? '').trim().toLowerCase());
    if (!source) return error(`source "${raw.source_name ?? ''}" is not registered`);
    const deadline = text(raw.deadline)?.replace(' ', 'T') ?? null;
    const parsed = opportunityFieldsSchema.safeParse({
      title: raw.title ?? '',
      organizationName: raw.organization_name ?? '',
      type: raw.type?.trim(),
      sourceId: null,
      sourceUrl: raw.source_url ?? '',
      applicationUrl: text(raw.application_url),
      eligibleGeography: list(raw.eligible_geography),
      sectors: list(raw.sectors),
      stages: list(raw.stages),
      rolling: raw.rolling?.trim().toLowerCase() === 'yes',
      deadline,
      deadlineTimezone: text(raw.deadline_timezone),
      publicationDate: text(raw.publication_date),
      description: text(raw.description),
      eligibility: text(raw.eligibility),
      benefits: text(raw.benefits),
      requirements: text(raw.requirements),
      unconfirmedFields: list(raw.unconfirmed_fields).map((f) => CAMEL[f] ?? f),
    });
    if (!parsed.success) return issues(parsed.error).forEach(error);
    const fields = parsed.data;
    const deadlineAt =
      fields.deadline && fields.deadlineTimezone
        ? toUtcInstant(fields.deadline, fields.deadlineTimezone).at
        : null;
    const check = checkPublish(
      { ...fields, isRolling: fields.rolling, deadlineAt },
      { permittedUse: source.permittedUse, domains: source.domains },
    );
    if (!check.ok) return check.problems.forEach(error);
    if (deadlineAt && deadlineAt.getTime() <= now.getTime()) return error('DEADLINE_PASSED');
    const url = normalizeSourceUrl(fields.sourceUrl);
    if (used.has(url))
      return error('DUPLICATE_SOURCE_URL: an open or draft listing or an earlier row');
    used.add(url);

    let verify: ImportPlan['listings'][number]['verify'] = null;
    if (raw.verification_status?.trim() === 'verified') {
      const method = raw.check_method?.trim() as CheckMethod;
      const note = (raw.check_note ?? '').trim();
      if (CHECK_METHODS.includes(method) && note.length >= 5) verify = { method, note };
      else
        plan.warnings.push({
          row,
          file: 'listings',
          message: 'verified without method and note: imported unverified (A-6)',
        });
    }
    const checked = text(raw.last_checked_at);
    const lastCheckedAt =
      checked && /^\d{4}-\d{2}-\d{2}$/.test(checked) ? new Date(`${checked}T12:00:00Z`) : null;
    if (checked && !lastCheckedAt) error('last_checked_at: DATE_INVALID');
    else {
      plan.listings.push({
        row,
        sourceName: (raw.source_name ?? '').trim(),
        fields: { ...fields, sourceId: source.id || null },
        verify,
        lastCheckedAt,
      });
    }
  });
  return plan;
}

/** Writes a valid plan as `actor`; returns how many listings went live and what failed. */
export async function commitImport(
  plan: ImportPlan,
  actor: Actor,
  deps: {
    sources: SourcesService;
    curation: CurationService;
    lifecycle: ListingLifecycleService;
    verification: VerificationService;
    sourceIdByName: (name: string) => Promise<string | null>;
    setLastChecked: (id: string, at: Date) => Promise<void>;
    clock: Clock;
  },
): Promise<{ published: number; verified: number; failed: Problem[] }> {
  const failed: Problem[] = [];
  for (const source of plan.sources) {
    if (!source.existingId) await deps.sources.create(actor, source.data);
  }
  let published = 0;
  let verified = 0;
  for (const item of plan.listings) {
    try {
      const sourceId = item.fields.sourceId ?? (await deps.sourceIdByName(item.sourceName));
      const id = await deps.curation.save(actor, null, { fields: { ...item.fields, sourceId } });
      await deps.lifecycle.publish(actor, id);
      published += 1;
      if (item.verify) {
        try {
          await deps.verification.verify(actor, id, item.verify);
          verified += 1;
        } catch (error) {
          failed.push({
            row: item.row,
            file: 'listings',
            message: `published, not verified: ${String(error)}`,
          });
        }
      }
      if (item.lastCheckedAt) await deps.setLastChecked(id, item.lastCheckedAt);
    } catch (error) {
      failed.push({ row: item.row, file: 'listings', message: String(error) });
    }
  }
  return { published, verified, failed };
}
