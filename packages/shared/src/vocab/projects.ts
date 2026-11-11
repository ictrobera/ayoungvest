// Controlled vocabularies for projects (PP1.6-S01, PRJ-02, PRJ-03, PRJ-05), approved in
// docs/decisions/vocabularies-r1.md (D-220). Codes are stored in the database and append-only,
// like the profile lists. English labels live in locales/en/vocab.json under the same names.

export const PROJECT_TYPES = [
  'startup',
  'business_idea',
  'invention',
  'research',
  'prototype',
  'open_source',
  'social_innovation',
] as const;

/** In order, earliest first; shown as "stage as described by the team" (PRJ-03). */
export const PROJECT_STAGES = [
  'exploring_problem',
  'idea',
  'concept',
  'prototype',
  'mvp',
  'pilot',
  'early_users',
  'revenue',
  'growth',
] as const;

/** `investment_interest` is informational only until legal review (C-4, PRJ-15). */
export const SUPPORT_NEEDED = [
  'co_founder',
  'developer',
  'designer',
  'domain_expert',
  'mentor',
  'pilot_customer',
  'supplier',
  'equipment_workspace',
  'partnership',
  'grant_information',
  'investment_interest',
] as const;

/** The 17 UN Sustainable Development Goals by name only, without the official icons (D-220). */
export const IMPACT_TAGS = [
  'sdg_01_no_poverty',
  'sdg_02_zero_hunger',
  'sdg_03_good_health',
  'sdg_04_quality_education',
  'sdg_05_gender_equality',
  'sdg_06_clean_water',
  'sdg_07_clean_energy',
  'sdg_08_decent_work',
  'sdg_09_industry_innovation',
  'sdg_10_reduced_inequalities',
  'sdg_11_sustainable_cities',
  'sdg_12_responsible_consumption',
  'sdg_13_climate_action',
  'sdg_14_life_below_water',
  'sdg_15_life_on_land',
  'sdg_16_peace_justice',
  'sdg_17_partnerships',
] as const;

export type ProjectType = (typeof PROJECT_TYPES)[number];
export type ProjectStage = (typeof PROJECT_STAGES)[number];
