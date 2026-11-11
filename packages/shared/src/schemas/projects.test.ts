import { describe, expect, it } from 'vitest';

import {
  createProjectSchema,
  projectSectionSchemas,
  publishSchema,
  sectionUpdateSchema,
} from './projects.js';

// PP1.6-S01 (PRJ-01, PRJ-04–07, D-295 A-2): the project contracts.

const create = {
  title: 'Soil sensors',
  summary: 'Low-cost soil moisture sensors for smallholder farms.',
  type: 'startup',
  stage: 'prototype',
  primarySector: 'agritech',
};
const issues = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
  result.success ? [] : result.error!.issues.map((i) => i.message);

describe('creating a project (PRJ-01)', () => {
  it('needs title, summary, type, stage and a primary sector from the lists', () => {
    expect(createProjectSchema.safeParse(create).success).toBe(true);
    expect(issues(createProjectSchema.safeParse({ ...create, title: ' ' }))).toEqual(['REQUIRED']);
    expect(issues(createProjectSchema.safeParse({ ...create, stage: 'unicorn' }))).toEqual([
      'VOCAB_INVALID',
    ]);
    expect(issues(createProjectSchema.safeParse({ ...create, summary: 'x'.repeat(161) }))).toEqual([
      'TOO_LONG',
    ]);
    expect(createProjectSchema.safeParse({ ...create, price: 100 }).success).toBe(false);
  });
});

describe('sections', () => {
  it('basics: up to two extra sectors, never the primary one again', () => {
    const basics = projectSectionSchemas.basics;
    expect(basics.safeParse({ ...create, extraSectors: ['fintech', 'climate'] }).success).toBe(
      true,
    );
    expect(issues(basics.safeParse({ ...create, extraSectors: ['agritech'] }))).toEqual([
      'DUPLICATE',
    ]);
    expect(
      issues(basics.safeParse({ ...create, extraSectors: ['fintech', 'climate', 'edtech'] })),
    ).toEqual(['limit:sectors:2']);
  });

  it('tags: caps and no duplicates (A-2)', () => {
    const tags = projectSectionSchemas.tags;
    const six = [
      'sdg_01_no_poverty',
      'sdg_02_zero_hunger',
      'sdg_03_good_health',
      'sdg_04_quality_education',
      'sdg_05_gender_equality',
      'sdg_06_clean_water',
    ];
    expect(issues(tags.safeParse({ impactTags: six }))).toEqual(['limit:impactTags:5']);
    expect(issues(tags.safeParse({ supportNeeded: ['mentor', 'mentor'] }))).toEqual(['DUPLICATE']);
    expect(tags.safeParse({ supportNeeded: ['mentor', 'investment_interest'] }).success).toBe(true);
  });

  it('details: empty text clears; skills and links have their caps', () => {
    expect(projectSectionSchemas.details.parse({ problem: '  ' })).toEqual({ problem: null });
    const skills = Array.from({ length: 21 }, (_, i) => `Skill ${i}`);
    expect(issues(projectSectionSchemas.skills.safeParse({ skills }))).toEqual(['limit:skills:20']);
    expect(
      issues(
        projectSectionSchemas.links.safeParse({ links: [{ label: 'Site', url: 'example.com' }] }),
      ),
    ).toEqual(['URL_INVALID']);
  });

  it('every save names the version it started from', () => {
    expect(sectionUpdateSchema.safeParse({ fields: {} }).success).toBe(false);
    expect(sectionUpdateSchema.safeParse({ expectedVersion: 3, fields: {} }).success).toBe(true);
  });
});

describe('publishing (PRJ-06, PRJ-07)', () => {
  it('needs one of the four levels', () => {
    expect(publishSchema.safeParse({}).success).toBe(false);
    expect(publishSchema.safeParse({ visibility: 'everyone' }).success).toBe(false);
    for (const visibility of ['public_summary', 'members', 'invited', 'private']) {
      expect(publishSchema.safeParse({ visibility }).success).toBe(true);
    }
  });
});
