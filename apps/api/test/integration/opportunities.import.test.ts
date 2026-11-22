import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { importOpportunities } from '../../src/scripts/opportunities-import.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';

// PP1.10-S05a (A-5, C-6, LEG-05, OPP-01; D-422 A-6, D-430): the seed import reads the two templates,
// reports every problem row by row in a dry run that saves nothing, and with --commit creates,
// publishes and verifies the valid rows as the given curator.
const clock = new FakeClock(new Date('2026-12-01T09:00:00Z'));
const { container } = buildTestApp({ clock });
const { prisma } = container;
const deps = {
  prisma,
  tx: container.tx,
  displayNames: container.displayNames,
  clock,
} as unknown as Parameters<typeof importOpportunities>[0];
const dir = mkdtempSync(join(tmpdir(), 'av-import-'));
let curatorEmail: string;

const SOURCES = [
  'source_name,domains,terms_url,permitted_use,terms_note,terms_checked_at,checked_by',
  'Example Foundation,example.org|apply.example.org,https://example.org/terms,link_and_summary,"Linking and short summaries allowed, with attribution.",2026-11-25,HG',
  'Closed Data Inc,closed.org,https://closed.org/terms,not_permitted,Terms forbid reuse.,2026-11-25,HG',
].join('\n');
const HEADER =
  'title,organization_name,type,source_name,source_url,application_url,eligible_geography,sectors,stages,deadline,deadline_timezone,rolling,publication_date,description,eligibility,benefits,requirements,unconfirmed_fields,verification_status,check_method,check_note,last_checked_at,collected_by';
const row = (cells: Record<string, string>) => {
  const base: Record<string, string> = {
    title: 'Green Seed Grant',
    organization_name: 'Example Foundation',
    type: 'grant',
    source_name: 'Example Foundation',
    source_url: 'https://example.org/calls/green-seed',
    eligible_geography: 'east_africa|ET',
    sectors: 'agritech|climate',
    stages: 'idea|prototype',
    deadline: '2027-01-31',
    deadline_timezone: 'Africa/Nairobi',
    rolling: 'no',
    verification_status: 'verified',
    check_method: 'official_source_page',
    check_note: 'All fields checked on the call page.',
    last_checked_at: '2026-11-25',
    collected_by: 'HG',
    ...cells,
  };
  return HEADER.split(',')
    .map((column) => {
      const value = base[column] ?? '';
      return /[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
    })
    .join(',');
};
function files(rows: string[]) {
  const sources = join(dir, 'sources.csv');
  const listings = join(dir, `listings-${Math.random().toString(36).slice(2)}.csv`);
  // A byte-order mark first, as Excel writes it.
  writeFileSync(sources, `${String.fromCharCode(0xfeff)}${SOURCES}\n`);
  writeFileSync(listings, `${HEADER}\n${rows.join('\n')}\n`);
  return ['--file', listings, '--sources', sources, '--curator', curatorEmail];
}

beforeEach(async () => {
  await truncateAll(prisma);
  curatorEmail = (await createVerifiedUser(container, { roles: ['member', 'curator'] })).email;
});
afterAll(() => container.lifecycle.shutdown());

describe('dry run', () => {
  it('reports every problem by row and saves nothing', async () => {
    const lines: string[] = [];
    const message = await importOpportunities(
      deps,
      files([
        row({}),
        row({ title: '' }),
        row({ title: 'Unknown source', source_name: 'Nobody' }),
        row({ title: 'Wrong domain', source_url: 'https://elsewhere.org/x' }),
        row({
          title: 'Forbidden',
          source_name: 'Closed Data Inc',
          source_url: 'https://closed.org/x',
        }),
        row({
          title: 'Same page again',
          source_url: 'https://www.example.org/calls/green-seed/?utm_source=x',
        }),
        row({
          title: 'Already closed',
          source_url: 'https://example.org/old',
          deadline: '2026-11-01',
        }),
        row({ title: 'No note', source_url: 'https://example.org/n', check_note: '' }),
        row({
          title: 'Rolling',
          source_url: 'https://example.org/r',
          deadline: '',
          deadline_timezone: '',
          rolling: 'yes',
        }),
      ]),
      (line) => lines.push(line),
    );
    expect(message).toBe(
      'dry run: 3 listing(s) valid (2 verified), 2 source(s), 6 error(s), 1 warning(s). Nothing saved; add --commit to import.',
    );
    expect(lines).toEqual([
      'error listings row 3: title: REQUIRED',
      'error listings row 4: source "Nobody" is not registered',
      'error listings row 5: SOURCE_DOMAIN_MISMATCH',
      'error listings row 6: SOURCE_NOT_PERMITTED',
      'error listings row 7: DUPLICATE_SOURCE_URL: an open or draft listing or an earlier row',
      'error listings row 8: DEADLINE_PASSED',
      'warning listings row 9: verified without method and note: imported unverified (A-6)',
    ]);
    expect(await prisma.opportunity.count()).toBe(0);
    expect(await prisma.opportunitySource.count()).toBe(0);
  });

  it('needs a curator or admin account', async () => {
    const member = (await createVerifiedUser(container)).email;
    const args = files([row({})]);
    args[args.length - 1] = member;
    await expect(importOpportunities(deps, args)).rejects.toThrow('--curator');
  });
});

describe('--commit', () => {
  it('registers the sources, publishes and verifies the valid rows, keeping last checked', async () => {
    const args = [
      ...files([
        row({}),
        row({
          title: 'Unverified',
          source_url: 'https://apply.example.org/u',
          verification_status: 'unverified',
        }),
        row({ title: 'Broken', source_url: 'https://elsewhere.org/x' }),
      ]),
      '--commit',
    ];
    const message = await importOpportunities(deps, args);
    expect(message).toMatch(/^imported: 2 published \(1 verified\), 0 failed;/);
    const listings = await prisma.opportunity.findMany({ orderBy: { title: 'asc' } });
    expect(
      listings.map((l) => [l.title, l.status, l.verificationStatus, l.lastCheckedAt.toISOString()]),
    ).toEqual([
      ['Green Seed Grant', 'open', 'verified', '2026-11-25T12:00:00.000Z'],
      ['Unverified', 'open', 'unverified', '2026-11-25T12:00:00.000Z'],
    ]);
    expect(await prisma.opportunitySource.count()).toBe(2);
    expect(await prisma.outboxEvent.count({ where: { type: 'OpportunityPublished' } })).toBe(2);
    // Run again: the sources are reused and every listing is now a duplicate.
    const again = await importOpportunities(deps, args);
    expect(again).toMatch(/0 published/);
    expect(await prisma.opportunitySource.count()).toBe(2);
  });
});
