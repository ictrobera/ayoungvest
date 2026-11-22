import { describe, expect, it } from 'vitest';

import { isKeyFieldChange, type KeyFields } from './key-fields.js';
import { fieldView } from './not-stated.js';
import { checkPublish, descriptionLimit, type PublishInput } from './publish-rules.js';

// Publishing, key-field changes and field views (PP1.10-S01b; OPP-01, OPP-04, C-6, LEG-05, D-422).

const source = { permittedUse: 'link_and_summary' as const, domains: ['example.org'] };
const listing: PublishInput = {
  title: 'Green Seed Grant',
  organizationName: 'Example Foundation',
  type: 'grant',
  sourceUrl: 'https://apply.example.org/green-seed',
  eligibleGeography: ['east_africa'],
  sectors: ['agritech'],
  stages: ['idea'],
  deadlineAt: new Date('2027-01-31T20:59:59Z'),
  isRolling: false,
  description: 'A short summary.',
};

describe('checkPublish', () => {
  it('passes a complete listing from a permitted, matching source', () => {
    expect(checkPublish(listing, source)).toEqual({ ok: true });
  });

  it('lists every missing required field', () => {
    const result = checkPublish(
      { ...listing, title: ' ', sectors: [], eligibleGeography: [], deadlineAt: null },
      source,
    );
    expect(result).toEqual({
      ok: false,
      problems: [
        'REQUIRED:title',
        'REQUIRED:eligibleGeography',
        'REQUIRED:sectors',
        'DEADLINE_OR_ROLLING',
      ],
    });
  });

  it('needs exactly one of a deadline and rolling', () => {
    expect(checkPublish({ ...listing, isRolling: true }, source)).toEqual({
      ok: false,
      problems: ['DEADLINE_OR_ROLLING'],
    });
    expect(checkPublish({ ...listing, isRolling: true, deadlineAt: null }, source)).toEqual({
      ok: true,
    });
  });

  it('needs a registered source that permits use and matches the URL (C-6, LEG-05)', () => {
    expect(checkPublish(listing, null)).toEqual({ ok: false, problems: ['SOURCE_REQUIRED'] });
    for (const permittedUse of ['unknown', 'not_permitted'] as const) {
      expect(checkPublish(listing, { ...source, permittedUse })).toEqual({
        ok: false,
        problems: ['SOURCE_NOT_PERMITTED'],
      });
    }
    expect(checkPublish({ ...listing, sourceUrl: 'https://other.org/x' }, source)).toEqual({
      ok: false,
      problems: ['SOURCE_DOMAIN_MISMATCH'],
    });
  });

  it('keeps descriptions to a summary unless the source permits full text', () => {
    const long = { ...listing, description: 'x'.repeat(1_501) };
    expect(descriptionLimit('link_and_summary')).toBe(1_500);
    expect(checkPublish(long, source)).toEqual({ ok: false, problems: ['DESCRIPTION_TOO_LONG'] });
    expect(checkPublish(long, { ...source, permittedUse: 'full_text_permitted' })).toEqual({
      ok: true,
    });
  });
});

describe('isKeyFieldChange (a change that resets verification)', () => {
  const before: KeyFields = {
    deadlineAt: new Date('2027-01-31T20:59:59Z'),
    deadlineTimezone: 'Africa/Nairobi',
    deadlineDateOnly: true,
    isRolling: false,
    eligibility: 'Startups in East Africa.',
    benefits: 'USD 10,000',
    sourceUrl: 'https://example.org/green-seed',
    organizationName: 'Example Foundation',
  };

  it('is false for no change, whitespace, or a tracking param on the source URL', () => {
    expect(isKeyFieldChange(before, { ...before })).toBe(false);
    expect(isKeyFieldChange(before, { ...before, benefits: ' USD 10,000 ' })).toBe(false);
    expect(
      isKeyFieldChange(before, {
        ...before,
        sourceUrl: 'https://www.example.org/green-seed/?utm_source=x',
      }),
    ).toBe(false);
    expect(
      isKeyFieldChange(before, { ...before, deadlineAt: new Date(before.deadlineAt!.getTime()) }),
    ).toBe(false);
  });

  it.each([
    ['deadlineAt', new Date('2027-02-28T20:59:59Z')],
    ['deadlineTimezone', 'Africa/Addis_Ababa'],
    ['deadlineDateOnly', false],
    ['isRolling', true],
    ['eligibility', 'Startups anywhere.'],
    ['benefits', 'USD 20,000'],
    ['sourceUrl', 'https://example.org/green-seed-2'],
    ['organizationName', 'Example Trust'],
  ] as const)('is true when %s changes', (field, value) => {
    expect(isKeyFieldChange(before, { ...before, [field]: value })).toBe(true);
  });

  it('treats clearing a value as a change', () => {
    expect(isKeyFieldChange(before, { ...before, eligibility: null })).toBe(true);
  });
});

describe('fieldView (OPP-04)', () => {
  it('stated, unconfirmed or not stated; never blank', () => {
    expect(fieldView('USD 10,000', false)).toEqual({ state: 'stated', value: 'USD 10,000' });
    expect(fieldView('USD 10,000', true)).toEqual({ state: 'unconfirmed', value: 'USD 10,000' });
    expect(fieldView(null, false)).toEqual({ state: 'not_stated', value: null });
    expect(fieldView('  ', true)).toEqual({ state: 'not_stated', value: null });
    expect(fieldView([], false)).toEqual({ state: 'not_stated', value: null });
    expect(fieldView(['ET'], true)).toEqual({ state: 'unconfirmed', value: ['ET'] });
  });
});
