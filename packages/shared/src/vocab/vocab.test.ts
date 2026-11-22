import { describe, expect, it } from 'vitest';

import vocab from '../../locales/en/vocab.json' with { type: 'json' };
import { limits } from '../constants/limits.js';

import {
  ALL_LANGUAGES,
  CAN_HELP_WITH,
  CHECK_METHODS,
  COMMON_LANGUAGES,
  COUNTRIES,
  FIRST_COUNTRY,
  GEOGRAPHY_REGIONS,
  IMPACT_TAGS,
  POST_CATEGORIES,
  LANGUAGE_PROFICIENCY,
  LOOKING_FOR,
  OPPORTUNITY_TYPES,
  PROJECT_STAGES,
  PROJECT_TYPES,
  ROLES,
  SECTORS,
  SUPPORT_NEEDED,
  VOCAB_KINDS,
  countryName,
  isGeographyCode,
  isValidCode,
  languageName,
} from './index.js';

// Profile vocabularies (PP1.3-S01, D-220, D-256).
const labels = vocab as unknown as Record<string, Record<string, string>>;

describe('controlled vocabularies', () => {
  it.each([
    ['roles', ROLES],
    ['sectors', SECTORS],
    ['lookingFor', LOOKING_FOR],
    ['canHelpWith', CAN_HELP_WITH],
    ['proficiency', LANGUAGE_PROFICIENCY],
    ['projectTypes', PROJECT_TYPES],
    ['projectStages', PROJECT_STAGES],
    ['supportNeeded', SUPPORT_NEEDED],
    ['impactTags', IMPACT_TAGS],
    ['postCategories', POST_CATEGORIES],
    ['opportunityTypes', OPPORTUNITY_TYPES],
    ['geographyRegions', GEOGRAPHY_REGIONS],
    ['checkMethods', CHECK_METHODS],
  ] as const)('every %s code has an English label (T1)', (kind, codes) => {
    expect(codes.filter((code) => !labels[kind]?.[code])).toEqual([]);
    expect(Object.keys(labels[kind] ?? {}).sort()).toEqual([...codes].sort());
  });

  it('codes are unique, lowercase snake_case', () => {
    for (const codes of [
      ROLES,
      SECTORS,
      LOOKING_FOR,
      CAN_HELP_WITH,
      PROJECT_TYPES,
      PROJECT_STAGES,
      SUPPORT_NEEDED,
      IMPACT_TAGS,
      OPPORTUNITY_TYPES,
      GEOGRAPHY_REGIONS,
      CHECK_METHODS,
    ]) {
      expect(new Set(codes).size).toBe(codes.length);
      for (const code of codes) expect(code).toMatch(/^[a-z][a-z0-9_]*$/);
    }
  });

  it('includes the approved additions (D-220)', () => {
    expect(ROLES).toContain('employee');
    expect(LOOKING_FOR).toContain('job_internship');
    expect(labels.sectors?.mobility).toBe('Transport and mobility');
    expect(labels.sectors?.logistics).toBe('Logistics and supply chain');
  });

  it('has the approved project lists (PP1.6-S01, D-220)', () => {
    expect([PROJECT_TYPES.length, PROJECT_STAGES.length, SUPPORT_NEEDED.length]).toEqual([
      7, 9, 11,
    ]);
    expect(IMPACT_TAGS).toHaveLength(17);
    expect(PROJECT_STAGES[0]).toBe('exploring_problem');
    expect(labels.supportNeeded?.investment_interest).toBe('Interest from investors');
  });
});

describe('opportunity vocabularies (PP1.10-S01a, A-1)', () => {
  it('has the planned types, regions and check methods', () => {
    expect(OPPORTUNITY_TYPES).toHaveLength(10);
    expect(OPPORTUNITY_TYPES).toContain('incubator');
    expect(GEOGRAPHY_REGIONS[0]).toBe('global');
    expect(GEOGRAPHY_REGIONS).toHaveLength(11);
    expect(CHECK_METHODS).toEqual([
      'official_source_page',
      'contacted_organization',
      'partner_submitted',
      'other',
    ]);
  });

  it('eligible geography is a region (lowercase) or an ISO country (uppercase)', () => {
    for (const code of ['global', 'east_africa', 'ET', 'KE'])
      expect(isGeographyCode(code)).toBe(true);
    for (const code of ['et', 'EAST_AFRICA', 'Global', 'XX', ''])
      expect(isGeographyCode(code)).toBe(false);
  });
});

describe('languages and countries', () => {
  it('has 183 ISO 639-1 codes plus sid and wal, lowercase and unique (A-1)', () => {
    expect(ALL_LANGUAGES).toHaveLength(185);
    expect(new Set(ALL_LANGUAGES).size).toBe(ALL_LANGUAGES.length);
    for (const code of ALL_LANGUAGES) expect(code).toMatch(/^[a-z]{2,3}$/);
  });

  it('lists the common languages in order, all from the full list (D-256)', () => {
    expect(COMMON_LANGUAGES).toEqual([
      'am',
      'om',
      'ti',
      'so',
      'aa',
      'sid',
      'wal',
      'en',
      'ar',
      'fr',
      'sw',
    ]);
    expect(COMMON_LANGUAGES.filter((code) => !ALL_LANGUAGES.includes(code))).toEqual([]);
  });

  it('every language has a readable English name, never the code', () => {
    const unnamed = ALL_LANGUAGES.filter((code) => languageName(code).toLowerCase() === code);
    expect(unnamed).toEqual([]);
    expect(languageName('am')).toBe('Amharic');
    expect(languageName('om')).toBe('Afaan Oromoo');
    expect(languageName('sid')).toBe('Sidamo');
    expect(languageName('wal')).toBe('Wolaytta');
  });

  it('has 249 ISO 3166-1 countries, each with a readable English name; Ethiopia first in pickers', () => {
    expect(COUNTRIES).toHaveLength(249);
    expect(new Set(COUNTRIES).size).toBe(249);
    expect(COUNTRIES.filter((code) => countryName(code).toUpperCase() === code)).toEqual([]);
    expect(FIRST_COUNTRY).toBe('ET');
    expect(countryName('ET')).toBe('Ethiopia');
  });

  it('falls back to English for an unknown interface locale', () => {
    expect(countryName('ET', 'xx-invalid-locale-!')).toBe('Ethiopia');
    expect(languageName('sid', 'xx-invalid-locale-!')).toBe('Sidamo');
  });
});

describe('isValidCode', () => {
  it('accepts codes of the kind and nothing else', () => {
    expect(isValidCode('roles', 'founder')).toBe(true);
    expect(isValidCode('roles', 'ceo')).toBe(false);
    expect(isValidCode('languages', 'sid')).toBe(true);
    expect(isValidCode('languages', 'SID')).toBe(false);
    expect(isValidCode('countries', 'ET')).toBe(true);
    expect(isValidCode('countries', 'et')).toBe(false);
    expect(VOCAB_KINDS).toEqual([
      'roles',
      'sectors',
      'lookingFor',
      'canHelpWith',
      'proficiency',
      'languages',
      'countries',
      'projectTypes',
      'projectStages',
      'supportNeeded',
      'impactTags',
      'postCategories',
      'opportunityTypes',
      'geographyRegions',
      'checkMethods',
    ]);
  });
});

describe('profile limits (D-i)', () => {
  it('has the agreed caps, all positive', () => {
    const p = limits.profile;
    expect(p).toMatchObject({
      nameMax: 100,
      headlineMax: 120,
      bioMax: 2_000,
      skills: { max: 30, nameMax: 60 },
      languagesMax: 15,
      tagsPerKindMax: 15,
      experiencesMax: 50,
      educationsMax: 50,
      publicationsMax: 100,
      links: { max: 10, labelMax: 60, urlMax: 2_048 },
    });
    const numbers = JSON.stringify(p).match(/\d+/g)!.map(Number);
    expect(numbers.every((n) => n > 0)).toBe(true);
    expect(Object.isFrozen(p.links)).toBe(true);
  });
});

describe('names in a browser with trimmed language data (Chrome, PP1.3-S08)', () => {
  it('falls back to the override map when Intl returns the code', () => {
    const real = Intl.DisplayNames;
    // A DisplayNames that knows nothing, like Chrome for these codes.
    (Intl as { DisplayNames: unknown }).DisplayNames = class {
      of(code: string) {
        return code;
      }
    };
    try {
      expect(languageName('aa')).toBe('Afar');
      expect(languageName('sid')).toBe('Sidamo');
      expect(languageName('bo')).toBe('Tibetan');
    } finally {
      (Intl as { DisplayNames: unknown }).DisplayNames = real;
    }
  });
});
