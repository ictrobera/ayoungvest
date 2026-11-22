import { listOf, ON } from '@/features/search/people-filters';

// Hub filters as URL values (PP1.10-S06a, OPP-05): comma-separated codes like the API takes them
// (PP1.10-S04a). Regions and one country share the API's `geographies` filter. "Include closed"
// asks for open and closed listings; "Verified only" and the deadline window are on or off.

export const OPPORTUNITY_LIST_FILTERS = ['types', 'sectors', 'stages', 'regions'] as const;
export type OpportunityListFilter = (typeof OPPORTUNITY_LIST_FILTERS)[number];

export const OPPORTUNITY_PARAMS = [
  'q',
  ...OPPORTUNITY_LIST_FILTERS,
  'country',
  'within',
  'includeClosed',
  'verifiedOnly',
] as const;
export type OpportunityParam = (typeof OPPORTUNITY_PARAMS)[number];
export type OpportunityState = Record<OpportunityParam, string>;

/** "Closes within" choices, in days. */
export const DEADLINE_WINDOWS = ['7', '30', '90'] as const;

const FILTERS = [
  ...OPPORTUNITY_LIST_FILTERS,
  'country',
  'within',
  'includeClosed',
  'verifiedOnly',
] as const;

/** How many filter values are chosen (the number on the Filters button). */
export const countOpportunityFilters = (state: OpportunityState): number =>
  FILTERS.reduce(
    (n, name) =>
      n +
      (OPPORTUNITY_LIST_FILTERS.includes(name as OpportunityListFilter)
        ? listOf(state[name]).length
        : state[name]
          ? 1
          : 0),
    0,
  );

/** Every filter emptied (the keyword stays). */
export const clearedOpportunities = (): Partial<OpportunityState> =>
  Object.fromEntries(FILTERS.map((name) => [name, ''])) as Partial<OpportunityState>;

/** The API's parameters for a URL state, with the viewer's time zone for the deadline labels. */
export function toApiParams(state: OpportunityState, page: number, timeZone: string) {
  const geographies = [...listOf(state.regions), ...(state.country ? [state.country] : [])];
  return {
    q: state.q,
    types: state.types,
    sectors: state.sectors,
    stages: state.stages,
    geographies: geographies.join(','),
    deadlineWithinDays: state.within,
    status: state.includeClosed === ON ? 'all' : '',
    verifiedOnly: state.verifiedOnly === ON ? 'true' : '',
    tz: timeZone,
    page: page > 1 ? String(page) : '',
  };
}

export { ON };
