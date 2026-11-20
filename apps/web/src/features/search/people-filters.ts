// People search filters as URL values (PP1.9-S08, NET-09): lists are comma-separated codes or
// skill names, like the API takes them (PP1.9-S03). Kept apart from the components so the chips,
// the panel and the page read them the same way.

export const LIST_FILTERS = [
  'skills',
  'sectors',
  'interests',
  'roles',
  'lookingFor',
  'canHelpWith',
  'languages',
] as const;
export type ListFilter = (typeof LIST_FILTERS)[number];

export const PEOPLE_PARAMS = [
  'q',
  'page',
  ...LIST_FILTERS,
  'languageMinLevel',
  'country',
  'city',
  'openToCofound',
] as const;
export type PeopleParam = (typeof PEOPLE_PARAMS)[number];
export type PeopleState = Record<PeopleParam, string>;

/** The filters only: everything but the keyword and the page. */
export const FILTER_PARAMS = PEOPLE_PARAMS.filter(
  (name): name is Exclude<PeopleParam, 'q' | 'page'> => name !== 'q' && name !== 'page',
);

export const listOf = (value: string): string[] => value.split(',').filter(Boolean);
export const joinList = (values: readonly string[]): string => values.join(',');

/** How many filter values are chosen (the number on the Filters button). */
export const countFilters = (state: PeopleState): number =>
  FILTER_PARAMS.reduce(
    (n, name) =>
      n +
      (LIST_FILTERS.includes(name as ListFilter)
        ? listOf(state[name]).length
        : state[name]
          ? 1
          : 0),
    0,
  );

/** Every filter emptied (the keyword stays). */
export const cleared = (): Partial<PeopleState> =>
  Object.fromEntries(FILTER_PARAMS.map((name) => [name, ''])) as Partial<PeopleState>;

/** The URL value of an on/off filter such as "Open to co-found". */
export const ON = 'true';
