import type { PersonResultDto } from '@ayoungvest/shared';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { ROUTES } from '../../app/routes';
import { renderApp, setupAppTest } from '../../test/render-app';

import { FindPeople } from './components/FindPeople';

// Network › Find people (PP1.9-S07, NET-09, UI-03; D-394): results from the URL, the keyword
// after typing stops, the count and "More than 500", pages, the empty state and the search wait.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const person = (over: Partial<PersonResultDto>): PersonResultDto => ({
  userId: 'u1',
  displayName: 'Hana Bekele',
  headline: null,
  avatarUrl: null,
  countryCode: null,
  city: null,
  languages: [],
  matchedSkills: [],
  connected: false,
  ...over,
});
const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });

function Where() {
  const location = useLocation();
  return <output data-testid="url">{location.search}</output>;
}

function show(
  path: string,
  answer: (query: URLSearchParams) => Response = () =>
    json(200, { data: { data: [], total: 0, page: 1 } }),
) {
  const queries: URLSearchParams[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = new URL(String(input), 'http://x');
    if (url.pathname.endsWith('/search/people')) {
      queries.push(url.searchParams);
      return answer(url.searchParams);
    }
    return json(200, { data: { user: null, csrfToken: 'c' } });
  });
  renderApp(
    <Routes>
      <Route
        path={ROUTES.network}
        element={
          <>
            <FindPeople />
            <Where />
          </>
        }
      />
    </Routes>,
    { path },
  );
  return queries;
}

describe('Find people', () => {
  it('searches with the keyword in the URL and shows each person', async () => {
    const queries = show('/network?tab=find&q=hana', () =>
      json(200, {
        data: {
          data: [
            person({
              headline: 'Soil sensors for small farms',
              city: 'Hawassa',
              languages: [{ code: 'en', proficiency: 'fluent' }],
              matchedSkills: ['Python'],
              connected: true,
            }),
            person({ userId: 'u2', displayName: 'Hanna Girma' }),
          ],
          total: 2,
          page: 1,
        },
      }),
    );
    expect(await screen.findByText('2 people')).toBeTruthy();
    expect(queries[0]?.get('q')).toBe('hana');
    expect(screen.getByRole('link', { name: 'Hana Bekele' })).toBeTruthy();
    expect(screen.getByText('Soil sensors for small farms')).toBeTruthy();
    expect(screen.getByText('Hawassa')).toBeTruthy();
    expect(screen.getByText('Matching skills: Python')).toBeTruthy();
    expect(screen.getByText('Connected')).toBeTruthy();
    expect(screen.getAllByText('Connected')).toHaveLength(1);
  });

  it('applies typing after it stops, keeps other URL values, and starts again at page 1', async () => {
    const queries = show('/network?tab=find&page=3', () =>
      json(200, { data: { data: [person({})], total: 1, page: 1 } }),
    );
    await screen.findByText('1 person');
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search people' }), {
      target: { value: '  abel ' },
    });
    await waitFor(() => expect(screen.getByTestId('url').textContent).toBe('?tab=find&q=abel'));
    await waitFor(() => expect(queries.at(-1)?.get('q')).toBe('abel'));
    expect(queries.at(-1)?.get('page')).toBeNull();
  });

  it('pages through results, and reads "More than 500 people" above the cap', async () => {
    const queries = show('/network?tab=find', (query) =>
      json(200, {
        data: {
          data: [person({ userId: `p${query.get('page') ?? 1}` })],
          total: '500+',
          page: Number(query.get('page') ?? 1),
        },
      }),
    );
    expect(await screen.findByText('More than 500 people')).toBeTruthy();
    expect(screen.getByText('Page 1 of 25')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Previous' }).hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Page 2 of 25')).toBeTruthy();
    expect(queries.at(-1)?.get('page')).toBe('2');
  });

  it('shows the empty state, and the search wording with the wait time when limited', async () => {
    show('/network?tab=find&q=zzz');
    expect(await screen.findByText('No results')).toBeTruthy();
    expect(screen.getByText('Try different words or remove some filters.')).toBeTruthy();
    cleanup();
    vi.restoreAllMocks();

    show('/network?tab=find&q=fast', () =>
      json(
        429,
        { error: { code: 'SEARCH_RATE_LIMITED', message: 'Too many searches', requestId: 'r1' } },
        { 'Retry-After': '30' },
      ),
    );
    expect(
      await screen.findByText(
        'You’re searching very quickly. Please wait 30 seconds and try again.',
      ),
    ).toBeTruthy();
  });
});

// PP1.9-S08 (NET-09, UC-02; FD-5c): the quick filter, the panel, the chips and Clear filters.
describe('Find people filters', () => {
  const url = () => new URLSearchParams(screen.getByTestId('url').textContent ?? '');

  it('"Open to co-found" toggles one filter, shown as a chip that removes it', async () => {
    const queries = show('/network?tab=find&q=soil');
    await screen.findByText('No results');
    fireEvent.click(screen.getByRole('button', { name: 'Open to co-found' }));
    await waitFor(() => expect(queries.at(-1)?.get('openToCofound')).toBe('true'));
    expect(url().get('q')).toBe('soil');
    expect(screen.getByRole('button', { name: 'Filters (1)' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove filter: Open to co-found' }));
    await waitFor(() => expect(url().get('openToCofound')).toBeNull());
  });

  it('the panel: a sector, and a minimum level only once a language is chosen', async () => {
    const queries = show('/network?tab=find');
    await screen.findByText('No results');
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    const panel = await screen.findByRole('dialog', { name: 'Filters' });
    const sectors = within(panel).getByRole('group', { name: 'Sectors' });
    fireEvent.click(within(sectors).getByRole('button', { name: 'Agriculture and food' }));
    await waitFor(() => expect(queries.at(-1)?.get('sectors')).toBe('agritech'));

    expect(within(panel).queryByLabelText('Minimum level')).toBeNull();
    fireEvent.click(within(panel).getByRole('button', { name: 'Amharic' }));
    fireEvent.change(await within(panel).findByLabelText('Minimum level'), {
      target: { value: 'fluent' },
    });
    await waitFor(() => expect(queries.at(-1)?.get('languageMinLevel')).toBe('fluent'));
    expect(queries.at(-1)?.get('languages')).toBe('am');
    // Removing the last language removes the level with it.
    fireEvent.click(within(panel).getByRole('button', { name: 'Amharic' }));
    await waitFor(() => expect(url().get('languageMinLevel')).toBeNull());
    expect(within(panel).queryByLabelText('Minimum level')).toBeNull();
    fireEvent.click(within(panel).getByRole('button', { name: 'Show results' }));
    expect(
      screen.getByRole('button', { name: 'Remove filter: Agriculture and food' }),
    ).toBeTruthy();
    // The panel renders every sector and role: slow in jsdom when all test files run at once.
  }, 20_000);

  it('chips for every chosen value; Clear filters keeps the keyword', async () => {
    show(
      '/network?tab=find&q=soil&sectors=agritech&languages=am&languageMinLevel=fluent&country=ET&city=Hawassa',
    );
    await screen.findByText('No results');
    for (const label of [
      'Agriculture and food',
      'Amharic',
      'At least Fluent',
      'Ethiopia',
      'Hawassa',
    ])
      expect(screen.getByRole('button', { name: `Remove filter: ${label}` })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Filters (5)' })).toBeTruthy();
    // The empty state offers Clear filters too; either one clears every filter.
    fireEvent.click(screen.getAllByRole('button', { name: 'Clear filters' })[0]!);
    await waitFor(() => expect(url().toString()).toBe('tab=find&q=soil'));
    expect(screen.getByRole('button', { name: 'Filters' })).toBeTruthy();
  });
});
