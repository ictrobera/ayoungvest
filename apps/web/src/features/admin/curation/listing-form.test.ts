import { describe, expect, it } from 'vitest';

import { check, emptyListing, fieldFor, toFields, type ListingValues } from './listing-form';

// The listing form's values (PP1.10-S08b): into the shared contract and back, checked with the API's
// schema, problems on the field the curator sees.

const filled = (over: Partial<ListingValues> = {}): ListingValues => ({
  ...emptyListing(),
  title: 'Green Seed Grant',
  organizationName: 'Example Foundation',
  type: 'grant',
  sourceUrl: 'https://example.org/calls/green-seed',
  regions: ['east_africa'],
  countries: ['ET'],
  sectors: ['agritech'],
  stages: ['idea'],
  deadlineDate: '2027-01-31',
  ...over,
});

describe('toFields', () => {
  it('joins regions and countries; a date with an optional time in the source zone', () => {
    expect(toFields(filled())).toMatchObject({
      eligibleGeography: ['east_africa', 'ET'],
      deadline: '2027-01-31',
      deadlineTimezone: 'Africa/Addis_Ababa',
      sourceId: null,
      applicationUrl: null,
    });
    expect(toFields(filled({ deadlineTime: '17:00' })).deadline).toBe('2027-01-31T17:00');
  });

  it('rolling drops the deadline and its "unconfirmed" mark', () => {
    expect(
      toFields(filled({ rolling: true, unconfirmed: ['deadline', 'benefits'] })),
    ).toMatchObject({ deadline: null, deadlineTimezone: null, unconfirmedFields: ['benefits'] });
  });
});

describe('check', () => {
  it('passes a complete listing', () => {
    expect(check(filled())).toEqual({});
  });

  it('puts problems on the fields the curator sees', () => {
    expect(check(filled({ title: '', regions: [], countries: [], deadlineDate: '' }))).toEqual({
      title: 'REQUIRED',
      regions: 'REQUIRED',
      deadlineDate: 'REQUIRED',
    });
    expect(check(filled({ sourceUrl: 'example.org' }))).toEqual({ sourceUrl: 'URL_INVALID' });
  });

  it('maps API paths to form fields', () => {
    expect(fieldFor('fields.sourceId')).toBe('sourceId');
    expect(fieldFor('eligibleGeography.0')).toBe('regions');
    expect(fieldFor('fields.deadline')).toBe('deadlineDate');
  });
});
