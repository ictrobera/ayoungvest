// Controlled vocabularies for profiles (PP1.3-S01, ACC-07, PRF-01, FD-5c), approved in
// docs/decisions/vocabularies-r1.md (D-220). Codes are stored in the database: they are
// append-only. Never rename or remove one once data exists; add a new code and migrate instead.
// English labels live in locales/en/vocab.json under the same names.

export const ROLES = [
  'founder',
  'inventor',
  'researcher',
  'student',
  'small_business_owner',
  'employee',
  'mentor',
  'expert',
  'executive',
  'investor',
  'developer',
  'designer',
  'organization_representative',
] as const;

/** Also used for interests (plan Q-6). */
export const SECTORS = [
  'agritech',
  'fintech',
  'healthtech',
  'edtech',
  'cleantech_energy',
  'climate',
  'manufacturing',
  'logistics',
  'mobility',
  'ecommerce_retail',
  'creative_media',
  'tourism_hospitality',
  'water_sanitation',
  'govtech',
  'social_impact',
  'deep_tech',
  'ai_data',
  'construction_housing',
  'other',
] as const;

/** `job_internship` is a profile signal only, never a job board (SCP-03, D-220). */
export const LOOKING_FOR = [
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
  'collaborators',
  'learning',
  'job_internship',
] as const;

/** Peer help, not professional advice (legal_basics, fundraising_readiness). */
export const CAN_HELP_WITH = [
  'co_founding',
  'mentoring',
  'software_development',
  'design',
  'domain_expertise',
  'business_strategy',
  'marketing',
  'finance',
  'legal_basics',
  'fundraising_readiness',
  'research',
  'manufacturing',
  'introductions',
] as const;

export const LANGUAGE_PROFICIENCY = ['basic', 'conversational', 'fluent', 'native'] as const;

export type Role = (typeof ROLES)[number];
export type Sector = (typeof SECTORS)[number];
export type LookingFor = (typeof LOOKING_FOR)[number];
export type CanHelpWith = (typeof CAN_HELP_WITH)[number];
export type LanguageProficiency = (typeof LANGUAGE_PROFICIENCY)[number];
