import { describe, expect, it } from 'vitest';

import {
  localDeadlineSchema,
  opportunityFieldsSchema,
  opportunitySourceSchema,
  sourceDomainSchema,
  timeZoneSchema,
} from './opportunities.js';

// Opportunity contracts (PP1.10-S01a, OPP-01, OPP-04, C-6).

const listing = {
  title: 'Green Seed Grant 2027',
  organizationName: 'Example Foundation',
  type: 'grant',
  sourceUrl: 'https://example.org/calls/green-seed',
  eligibleGeography: ['east_africa', 'ET'],
  sectors: ['agritech'],
  stages: ['idea', 'prototype'],
  deadline: '2027-01-31',
  deadlineTimezone: 'Africa/Nairobi',
};

const issues = (input: unknown) => {
  const result = opportunityFieldsSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((i) => `${i.path.join('.')}:${i.message}`);
};

describe('opportunityFieldsSchema (OPP-01)', () => {
  it('accepts the required fields and fills the optional ones with null ("not stated")', () => {
    const parsed = opportunityFieldsSchema.parse(listing);
    expect(parsed).toMatchObject({
      rolling: false,
      applicationUrl: null,
      description: null,
      eligibility: null,
      unconfirmedFields: [],
      sourceId: null,
    });
  });

  it('requires a deadline with its time zone, unless rolling', () => {
    expect(issues({ ...listing, deadline: null })).toEqual(['deadline:REQUIRED']);
    expect(issues({ ...listing, deadlineTimezone: null })).toEqual(['deadlineTimezone:REQUIRED']);
    expect(issues({ ...listing, deadline: null, deadlineTimezone: null, rolling: true })).toEqual(
      [],
    );
    expect(issues({ ...listing, rolling: true })).toEqual(['deadline:ROLLING_WITH_DEADLINE']);
    expect(
      issues({
        ...listing,
        deadline: null,
        deadlineTimezone: null,
        rolling: true,
        unconfirmedFields: ['deadline'],
      }),
    ).toEqual(['unconfirmedFields:ROLLING_WITH_DEADLINE']);
  });

  it('checks codes, lists and lengths', () => {
    expect(issues({ ...listing, type: 'loan' })).toEqual(['type:VOCAB_INVALID']);
    expect(issues({ ...listing, eligibleGeography: ['et'] })).toEqual([
      'eligibleGeography.0:VOCAB_INVALID',
    ]);
    expect(issues({ ...listing, eligibleGeography: [] })).toEqual(['eligibleGeography:REQUIRED']);
    expect(issues({ ...listing, sectors: [] })).toEqual(['sectors:REQUIRED']);
    expect(issues({ ...listing, stages: ['idea', 'idea'] })).toEqual(['stages:DUPLICATE']);
    expect(issues({ ...listing, title: '  ' })).toEqual(['title:REQUIRED']);
    expect(issues({ ...listing, sourceUrl: 'example.org/x' })).toEqual(['sourceUrl:URL_INVALID']);
    expect(issues({ ...listing, unconfirmedFields: ['title'] })).toHaveLength(1);
    expect(issues({ ...listing, extra: 1 })).toHaveLength(1);
  });

  it('keeps empty optional text as null, so the app shows "Not stated by source" (OPP-04)', () => {
    expect(opportunityFieldsSchema.parse({ ...listing, benefits: '   ' }).benefits).toBeNull();
  });
});

describe('deadline and time zone formats', () => {
  it('takes a date or a date and time, without a zone offset', () => {
    for (const ok of ['2026-12-15', '2026-12-15T17:00', '2026-12-31T23:59']) {
      expect(localDeadlineSchema.safeParse(ok).success).toBe(true);
    }
    for (const bad of ['2026-13-01', '2026-12-15T24:00', '2026-12-15T17:00Z', '15/12/2026', '']) {
      expect(localDeadlineSchema.safeParse(bad).success).toBe(false);
    }
  });

  it('takes IANA zone names only', () => {
    for (const ok of ['Africa/Addis_Ababa', 'Europe/London', 'America/New_York', 'UTC']) {
      expect(timeZoneSchema.safeParse(ok).success).toBe(true);
    }
    for (const bad of ['EAT', 'Mars/Olympus', 'UTC+3', '+03:00', '']) {
      expect(timeZoneSchema.safeParse(bad).success).toBe(false);
    }
  });
});

describe('sources (C-6, LEG-05)', () => {
  it('normalizes domains to lowercase and rejects schemes, paths and www.', () => {
    expect(sourceDomainSchema.parse(' Apply.Example.ORG ')).toBe('apply.example.org');
    for (const bad of [
      'https://example.org',
      'example.org/calls',
      'www.example.org',
      'localhost',
    ]) {
      expect(sourceDomainSchema.safeParse(bad).success).toBe(false);
    }
  });

  it('needs a name, at least one unique domain and a permitted use', () => {
    const source = {
      name: 'Example Foundation',
      domains: ['example.org'],
      permittedUse: 'unknown',
    };
    expect(opportunitySourceSchema.parse(source)).toMatchObject({
      termsUrl: null,
      termsNote: null,
    });
    expect(opportunitySourceSchema.safeParse({ ...source, domains: [] }).success).toBe(false);
    expect(
      opportunitySourceSchema.safeParse({ ...source, domains: ['example.org', 'EXAMPLE.org'] })
        .success,
    ).toBe(false);
    expect(opportunitySourceSchema.safeParse({ ...source, permittedUse: 'maybe' }).success).toBe(
      false,
    );
  });
});
