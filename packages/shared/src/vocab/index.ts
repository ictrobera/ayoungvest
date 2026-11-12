import { POST_CATEGORIES } from './content.js';
import { COUNTRIES } from './countries.js';
import { ALL_LANGUAGES } from './languages.js';
import { CAN_HELP_WITH, LANGUAGE_PROFICIENCY, LOOKING_FOR, ROLES, SECTORS } from './lists.js';
import { IMPACT_TAGS, PROJECT_STAGES, PROJECT_TYPES, SUPPORT_NEEDED } from './projects.js';

// Profile vocabularies (PP1.3-S01). Codes are append-only (see lists.ts).

export * from './lists.js';
export * from './languages.js';
export * from './countries.js';
export * from './display-names.js';
export * from './projects.js';
export * from './content.js';

export const VOCABS = Object.freeze({
  roles: ROLES,
  sectors: SECTORS,
  lookingFor: LOOKING_FOR,
  canHelpWith: CAN_HELP_WITH,
  proficiency: LANGUAGE_PROFICIENCY,
  languages: ALL_LANGUAGES,
  countries: COUNTRIES,
  // Projects (PP1.6-S01).
  projectTypes: PROJECT_TYPES,
  projectStages: PROJECT_STAGES,
  supportNeeded: SUPPORT_NEEDED,
  impactTags: IMPACT_TAGS,
  postCategories: POST_CATEGORIES,
});

export type VocabKind = keyof typeof VOCABS;
export const VOCAB_KINDS = Object.keys(VOCABS) as VocabKind[];

/** True when `code` is in the vocabulary (exact: lowercase languages, uppercase countries). */
export function isValidCode(kind: VocabKind, code: string): boolean {
  return (VOCABS[kind] as readonly string[]).includes(code);
}
