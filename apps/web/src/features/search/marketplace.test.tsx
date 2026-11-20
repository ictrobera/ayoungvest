import type { ProjectResultDto } from '@ayoungvest/shared';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { ROUTES } from '../../app/routes';
import { renderApp, setupAppTest } from '../../test/render-app';
import { sessionFor, type TestRole } from '../../test/session';

import { ProjectsBrowsePage } from './pages/ProjectsBrowsePage';

// The Marketplace (PP1.9-S10, PRJ-09, PRJ-06; D-b, D-c, D-398): what visitors and members see on
// a card, archived cards, the sort and "Include archived" in the URL, chips, "Show more" by
// cursor and by page, the empty state and the search wait.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const project = (over: Partial<ProjectResultDto> = {}): ProjectResultDto => ({
  id: '0190a000-0000-7000-8000-000000000001',
  title: 'Soil sensors',
  summary: 'Cheap sensors for small farms.',
  type: 'startup',
  stage: 'idea',
  primarySector: 'agritech',
  extraSectors: [],
  countryCode: null,
  city: 'Hawassa',
  supportNeeded: ['co_founder'],
  publishedAt: '2026-11-01T00:00:00.000Z',
  archived: false,
  ...over,
});
const page = (data: ProjectResultDto[], extra: Record<string, unknown> = {}) => ({
  data: { data, total: data.length, page: null, nextCursor: null, ...extra },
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
  answer: (query: URLSearchParams) => Response = () => json(200, page([])),
  as: TestRole = 'visitor',
) {
  const queries: URLSearchParams[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = new URL(String(input), 'http://x');
    if (url.pathname.endsWith('/search/projects')) {
      queries.push(url.searchParams);
      return answer(url.searchParams);
    }
    if (url.pathname.endsWith('/auth/session')) return json(200, { data: sessionFor(as) });
    return json(404, { error: { code: 'ROUTE_NOT_FOUND', message: 'x', requestId: 'r' } });
  });
  renderApp(
    <Routes>
      <Route
        path={ROUTES.projects}
        element={
          <>
            <ProjectsBrowsePage />
            <Where />
          </>
        }
      />
    </Routes>,
    { path },
  );
  return queries;
}
const url = () => new URLSearchParams(screen.getByTestId('url').textContent ?? '');

describe('Marketplace cards', () => {
  it('[D-b] a visitor sees the summary only, and "Sign up to connect with this team"', async () => {
    const queries = show('/projects?q=soil', () => json(200, page([project({ archived: false })])));
    expect(await screen.findByText('1 project')).toBeTruthy();
    expect(queries[0]?.get('q')).toBe('soil');
    expect(screen.getByRole('link', { name: 'Soil sensors' })).toBeTruthy();
    expect(screen.getByText('Cheap sensors for small farms.')).toBeTruthy();
    expect(screen.getByText('Startup · Idea · Agriculture and food · Hawassa')).toBeTruthy();
    expect(screen.getByText('Co-founder')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Sign up to connect with this team' }).getAttribute('href'),
    ).toBe(ROUTES.signUp);
  });

  it('[D-c] archived: the "Archived" label, no support needed, no sign-up prompt', async () => {
    show('/projects', () => json(200, page([project({ archived: true })])));
    expect(await screen.findByText('Archived')).toBeTruthy();
    expect(screen.queryByText('Co-founder')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Sign up to connect with this team' })).toBeNull();
  });

  it('a member sees the owner, followers and the matched text with the words marked', async () => {
    show(
      '/projects?q=drip%20water',
      () =>
        json(
          200,
          page([
            project({
              owner: { id: 'u-hana', displayName: 'Hana Bekele' },
              followersCount: 3,
              snippet: { field: 'problem', text: '…farmers lose Water to old drip lines…' },
            }),
          ]),
        ),
      'member',
    );
    expect(await screen.findByRole('link', { name: 'Hana Bekele' })).toBeTruthy();
    expect(screen.getByText('3 followers')).toBeTruthy();
    expect(screen.getByText('Problem:')).toBeTruthy();
    const marks = [...document.querySelectorAll('mark')].map((m) => m.textContent);
    expect(marks).toEqual(['Water', 'drip']);
    expect(screen.queryByRole('link', { name: 'Sign up to connect with this team' })).toBeNull();
  });
});

describe('Marketplace search', () => {
  it('"Best match" is offered only with a keyword; a chosen sort goes in the URL', async () => {
    const queries = show('/projects');
    await screen.findByText('No results');
    const sort = screen.getByLabelText('Sort by') as HTMLSelectElement;
    expect(sort.value).toBe('newest');
    expect(within(sort).queryByRole('option', { name: 'Best match' })).toBeNull();
    fireEvent.change(sort, { target: { value: 'followed' } });
    await waitFor(() => expect(queries.at(-1)?.get('sort')).toBe('followed'));
    cleanup();
    vi.restoreAllMocks();

    show('/projects?q=soil');
    await screen.findByText('No results');
    expect((screen.getByLabelText('Sort by') as HTMLSelectElement).value).toBe('relevance');
  });

  it('"Include archived" and the filters from the URL show as chips that remove themselves', async () => {
    const queries = show('/projects?sectors=agritech&skills=Python');
    await screen.findByText('No results');
    expect(queries[0]?.get('sectors')).toBe('agritech');
    expect(screen.getByRole('button', { name: 'Filters (2)' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Include archived' }));
    await waitFor(() => expect(queries.at(-1)?.get('includeArchived')).toBe('true'));
    fireEvent.click(screen.getByRole('button', { name: 'Remove filter: Agriculture and food' }));
    await waitFor(() => expect(url().get('sectors')).toBeNull());
    expect(url().get('skills')).toBe('Python');
    fireEvent.click(screen.getByRole('button', { name: 'Remove filter: Include archived' }));
    await waitFor(() => expect(url().get('includeArchived')).toBeNull());
  });

  it('"Show more" follows the cursor, and pages for relevance', async () => {
    const twenty = (prefix: string) =>
      Array.from({ length: 20 }, (_, i) =>
        project({ id: `${prefix}-${i}`, title: `${prefix} ${i}` }),
      );
    const queries = show('/projects', (query) =>
      query.get('cursor')
        ? json(200, page([project({ id: 'last', title: 'Last one' })], { total: 21 }))
        : json(200, page(twenty('Newest'), { total: 21, nextCursor: 'c1' })),
    );
    expect(await screen.findByText('21 projects')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
    expect(await screen.findByRole('link', { name: 'Last one' })).toBeTruthy();
    expect(queries.at(-1)?.get('cursor')).toBe('c1');
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
    cleanup();
    vi.restoreAllMocks();

    const relevance = show('/projects?q=soil', (query) =>
      json(
        200,
        page(twenty(`Page ${query.get('page') ?? 1}`), {
          total: '500+',
          page: Number(query.get('page') ?? 1),
        }),
      ),
    );
    expect(await screen.findByText('More than 500 projects')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
    expect(await screen.findByRole('link', { name: 'Page 2 0' })).toBeTruthy();
    expect(relevance.at(-1)?.get('page')).toBe('2');
  });

  it('shows the empty state, and the search wording with the wait time when limited', async () => {
    show('/projects?q=zzz');
    expect(await screen.findByText('No results')).toBeTruthy();
    cleanup();
    vi.restoreAllMocks();

    show('/projects?q=fast', () =>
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
