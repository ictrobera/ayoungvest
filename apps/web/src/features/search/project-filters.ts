import { listOf, ON } from './people-filters';

// Marketplace filters as URL values (PP1.9-S10, PRJ-09): comma-separated codes or skill names,
// like the API takes them (PP1.9-S06). "Include archived" is on or off; the sort is one of the
// API's, or empty for its default (relevance with a keyword, newest without).

export const PROJECT_LIST_FILTERS = [
  'types',
  'stages',
  'sectors',
  'supportNeeded',
  'skills',
] as const;
export type ProjectListFilter = (typeof PROJECT_LIST_FILTERS)[number];

export const PROJECT_PARAMS = [
  'q',
  'sort',
  ...PROJECT_LIST_FILTERS,
  'country',
  'city',
  'includeArchived',
] as const;
export type ProjectParam = (typeof PROJECT_PARAMS)[number];
export type ProjectState = Record<ProjectParam, string>;

const FILTERS = ['country', 'city', 'includeArchived', ...PROJECT_LIST_FILTERS] as const;

/** How many filter values are chosen (the number on the Filters button). */
export const countProjectFilters = (state: ProjectState): number =>
  FILTERS.reduce(
    (n, name) =>
      n +
      (PROJECT_LIST_FILTERS.includes(name as ProjectListFilter)
        ? listOf(state[name]).length
        : state[name]
          ? 1
          : 0),
    0,
  );

/** Every filter emptied (the keyword and the sort stay). */
export const clearedProjects = (): Partial<ProjectState> =>
  Object.fromEntries(FILTERS.map((name) => [name, ''])) as Partial<ProjectState>;

/** The sort shown: the chosen one, or what the API picks (relevance needs a keyword). */
export const shownSort = (state: ProjectState): string =>
  state.sort && (state.sort !== 'relevance' || state.q)
    ? state.sort
    : state.q
      ? 'relevance'
      : 'newest';

export { ON };
