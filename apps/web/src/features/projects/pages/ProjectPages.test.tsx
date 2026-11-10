import type { ProjectDto } from '@ayoungvest/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import i18next from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { setupAppTest } from '../../../test/render-app';
import { sessionFor } from '../../../test/session';

import { routes } from '@/app/router';
import { ThemeProvider } from '@/shared/theme/ThemeProvider';

// Creating and editing projects (PP1.6-S09, PRJ-01–03, UI-05): the five required fields, the stage
// note, the sector rules, errors in words with the typed values kept, and the editor's status.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
vi.setConfig({ testTimeout: 20_000 });
const SLOW = { timeout: 15_000 };

const ID = '0190a000-0000-7000-8000-0000000000cc';
const PROJECT: ProjectDto = {
  access: 'full',
  id: ID,
  title: 'Soil sensors',
  summary: 'Cheap soil moisture sensors.',
  type: 'startup',
  stage: 'idea',
  primarySector: 'agritech',
  extraSectors: [],
  countryCode: null,
  city: null,
  supportNeeded: [],
  owner: { id: 'o', displayName: 'Hanna Girma' },
  coverUrl: null,
  coverMediaId: null,
  status: 'draft',
  publishedAt: null,
  visibility: 'private',
  problem: null,
  solution: null,
  targetUsers: null,
  evidence: null,
  impactTags: [],
  skills: [],
  links: [],
  media: [],
  sectionVersions: { basics: 2, details: 0, location: 0, tags: 0, skills: 0, links: 0 },
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const failure = (status: number, code: string, fieldErrors?: Record<string, string[]>) =>
  json(status, {
    error: { code, message: 'x', requestId: 'r', ...(fieldErrors && { details: { fieldErrors } }) },
  });

type Handler = (body: Record<string, unknown>) => Response;
function open(
  path: string,
  options: { project?: Response; create?: Handler; patch?: Handler; verified?: boolean } = {},
) {
  const sent: { url: string; body: Record<string, unknown> }[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    if (url.endsWith('/auth/session')) {
      const session = sessionFor('member');
      return json(200, {
        data: {
          ...session,
          user: session.user && { ...session.user, emailVerified: options.verified ?? true },
        },
      });
    }
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    if (init?.method === 'POST' && url.endsWith('/projects')) {
      sent.push({ url, body });
      return (options.create ?? (() => json(201, { data: PROJECT })))(body);
    }
    if (init?.method === 'PATCH') {
      sent.push({ url, body });
      return (options.patch ?? (() => json(200, { data: PROJECT })))(body);
    }
    if (url.endsWith(`/projects/${ID}`)) return options.project ?? json(200, { data: PROJECT });
    return failure(404, 'ROUTE_NOT_FOUND');
  });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ThemeProvider>
        <I18nextProvider i18n={i18next}>
          <RouterProvider router={router} />
        </I18nextProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
  return { sent, router };
}

const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement;
const set = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
const fillRequired = () => {
  set('Project name', 'Soil sensors');
  set('One-line summary', 'Cheap soil moisture sensors.');
  set('Type of project', 'startup');
  set('Stage', 'idea');
  set('Main sector', 'agritech');
};

describe('[PRJ-01] /projects/new', () => {
  it('needs all five fields, then creates the draft and opens the editor', async () => {
    const { sent, router } = open('/projects/new');
    await screen.findByRole('heading', { level: 1, name: 'Post a project' }, SLOW);
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findAllByText('Fill in this field.')).toHaveLength(2);
    expect(screen.getAllByText('Choose an option from the list.')).toHaveLength(3);
    expect(sent).toHaveLength(0);
    fillRequired();
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/projects/${ID}/edit`));
    expect(sent[0]!.body).toEqual({
      title: 'Soil sensors',
      summary: 'Cheap soil moisture sensors.',
      type: 'startup',
      stage: 'idea',
      primarySector: 'agritech',
    });
  });

  it('[PRJ-03] the stage is described by the note', async () => {
    open('/projects/new');
    await screen.findByLabelText('Stage', {}, SLOW);
    const note = screen.getByText('Stage as described by the team. AyoungVest doesn’t check it.');
    expect(field('Stage').getAttribute('aria-describedby')).toContain(note.id);
  });

  it('[UI-05] a server field error shows at the field and keeps the values', async () => {
    open('/projects/new', {
      create: () => failure(422, 'VALIDATION_FAILED', { title: ['TOO_LONG'] }),
    });
    await screen.findByLabelText('Project name', {}, SLOW);
    fillRequired();
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText('This is too long.')).toBeTruthy();
    expect(field('Project name').value).toBe('Soil sensors');
  });

  it('[ACC-03] an unconfirmed email gets the verify prompt instead of the button', async () => {
    open('/projects/new', { verified: false });
    await screen.findByLabelText('Project name', {}, SLOW);
    expect(screen.queryByRole('button', { name: 'Save draft' })).toBeNull();
    expect(screen.getByRole('button', { name: /verification email/i })).toBeTruthy();
  });
});

describe('[PRJ-02] the editor: Basics', () => {
  it('shows the status, saves from the loaded version and never the main sector twice', async () => {
    const { sent } = open(`/projects/${ID}/edit`);
    await screen.findByRole('heading', { level: 1, name: 'Edit project' }, SLOW);
    expect(screen.getByText('Draft')).toBeTruthy();
    const others = screen.getByRole('group', { name: 'Other sectors (up to 2)' });
    expect(within(others).queryByRole('button', { name: 'Agriculture and food' })).toBeNull();
    fireEvent.click(within(others).getByRole('button', { name: 'Finance' }));
    fireEvent.click(within(others).getByRole('button', { name: 'Health' }));
    expect(
      (within(others).getByRole('button', { name: 'Education' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    fireEvent.click(screen.getAllByRole('button', { name: 'Save changes' })[0]!); // Basics
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]!.url).toContain(`/projects/${ID}/sections/basics`);
    expect(sent[0]!.body).toMatchObject({
      expectedVersion: 2,
      checkpoint: true,
      fields: { extraSectors: ['fintech', 'healthtech'], primarySector: 'agritech' },
    });
  });

  it('a conflict shows its message and keeps the values', async () => {
    open(`/projects/${ID}/edit`, { patch: () => failure(409, 'EDIT_CONFLICT') });
    await screen.findByLabelText('Project name', {}, SLOW);
    set('Project name', 'Soil sensors 2');
    fireEvent.click(screen.getAllByRole('button', { name: 'Save changes' })[0]!); // Basics
    expect(await screen.findByText(/Someone else saved this section/)).toBeTruthy();
    expect(field('Project name').value).toBe('Soil sensors 2');
  });

  it('archived projects are read-only', async () => {
    open(`/projects/${ID}/edit`, {
      project: json(200, { data: { ...PROJECT, status: 'archived' } }),
    });
    await screen.findByText('This project is archived, so it can’t be changed.', {}, SLOW);
    expect(field('Project name').matches(':disabled')).toBe(true); // inside a disabled fieldset
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull();
  });

  it.each([
    ['someone outside the team', json(200, { data: { ...PROJECT, sectionVersions: undefined } })],
    ['a hidden project', failure(404, 'PROJECT_NOT_FOUND')],
    ['a private one', failure(403, 'PROJECT_PRIVATE')],
  ])('%s gets the not-found page', async (_case, project) => {
    open(`/projects/${ID}/edit`, { project });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Page not found' }, SLOW),
    ).toBeTruthy();
  });
});

describe('[PRJ-04, PRJ-05] the editor: the other sections (S10)', () => {
  const ready = () => screen.findByRole('heading', { level: 2, name: 'Links' }, SLOW);
  const section = (name: string) =>
    screen.getByRole('heading', { level: 2, name }).closest('section') as HTMLElement;
  const saveIn = (name: string) =>
    fireEvent.click(within(section(name)).getByRole('button', { name: 'Save changes' }));

  it('shows the six sections in order', async () => {
    open(`/projects/${ID}/edit`);
    await ready();
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Basics',
      'Details',
      'Location',
      'Support and impact',
      'Skills',
      'Links',
    ]);
  });

  it('details: counts characters, sends empty text as null, from its own version', async () => {
    const { sent } = open(`/projects/${ID}/edit`);
    await ready();
    set('Problem', 'Farmers water too much.');
    expect(screen.getByText('23 of 2000 characters')).toBeTruthy();
    saveIn('Details');
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]!.url).toContain('/sections/details');
    expect(sent[0]!.body).toMatchObject({
      expectedVersion: 0,
      fields: {
        problem: 'Farmers water too much.',
        solution: null,
        targetUsers: null,
        evidence: null,
      },
    });
  });

  it('location and support: a country, a city and chosen help', async () => {
    const { sent } = open(`/projects/${ID}/edit`);
    await ready();
    set('Country', 'ET');
    set('City or town', 'Hawassa');
    saveIn('Location');
    const help = within(section('Support and impact'));
    fireEvent.click(help.getByRole('button', { name: 'Co-founder' }));
    saveIn('Support and impact');
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[0]!.body).toMatchObject({ fields: { countryCode: 'ET', city: 'Hawassa' } });
    expect(sent[1]!.body).toMatchObject({
      fields: { supportNeeded: ['co_founder'], impactTags: [] },
    });
  });

  it('impact goals stop at five', async () => {
    open(`/projects/${ID}/edit`);
    await ready();
    const goals = screen.getByRole('group', { name: 'Impact goals (up to 5)' });
    const chips = within(goals).getAllByRole('button');
    for (const chip of chips.slice(0, 5)) fireEvent.click(chip);
    expect((chips[5] as HTMLButtonElement).disabled).toBe(true);
  });

  it('skills are added with Enter and saved', async () => {
    const { sent } = open(`/projects/${ID}/edit`);
    await ready();
    const input = field('Skills needed');
    fireEvent.change(input, { target: { value: 'Embedded systems' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    saveIn('Skills');
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]!.body).toMatchObject({ fields: { skills: ['Embedded systems'] } });
  });

  it('[UI-05] a bad web address is caught at its field; a good one is sent without row keys', async () => {
    const { sent } = open(`/projects/${ID}/edit`);
    await ready();
    fireEvent.click(screen.getByRole('button', { name: 'Add link' }));
    set('Link name', 'Prototype');
    set('Web address', 'example.com');
    saveIn('Links');
    expect(
      await screen.findByText('Enter a web address that starts with http:// or https://.'),
    ).toBeTruthy();
    expect(sent).toHaveLength(0);
    set('Web address', 'https://example.com');
    saveIn('Links');
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]!.body).toMatchObject({
      fields: { links: [{ label: 'Prototype', url: 'https://example.com' }] },
    });
  });
});
