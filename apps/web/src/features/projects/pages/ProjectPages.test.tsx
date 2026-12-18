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

// The device copy (PP1.6-S11): an in-memory IndexedDB stand-in for this file.
const stored = vi.hoisted(() => {
  (globalThis as { indexedDB?: unknown }).indexedDB ??= {};
  return new Map<string, unknown>();
});
vi.mock('idb-keyval', () => ({
  get: async (key: string) => stored.get(key),
  set: async (key: string, value: unknown) => void stored.set(key, value),
  del: async (key: string) => void stored.delete(key),
}));

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  stored.clear();
  vi.useRealTimers();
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
  acceptingJoinRequests: true,
  myPermission: 'owner',
  sectionVersions: { basics: 2, details: 0, location: 0, tags: 0, skills: 0, links: 0 },
};

const basicsOf = (p: ProjectDto) => ({
  title: p.title,
  summary: p.summary,
  type: p.type,
  stage: p.stage,
  primarySector: p.primarySector,
  extraSectors: p.extraSectors,
});
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const failure = (status: number, code: string, fieldErrors?: Record<string, string[]>) =>
  json(status, {
    error: { code, message: 'x', requestId: 'r', ...(fieldErrors && { details: { fieldErrors } }) },
  });

type Handler = (body: Record<string, unknown>) => Response;
function open(
  path: string,
  options: {
    project?: Response;
    create?: Handler;
    patch?: Handler;
    publish?: Handler;
    lifecycle?: (url: string, method: string, body: Record<string, unknown>) => Response;
    mine?: unknown[];
    verified?: boolean;
    visitor?: boolean;
  } = {},
) {
  const sent: { url: string; body: Record<string, unknown> }[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    if (url.endsWith('/auth/session')) {
      const session = sessionFor(options.visitor ? 'visitor' : 'member');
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
    if (['/publish', '/unpublish', '/visibility'].some((end) => url.endsWith(end))) {
      sent.push({ url, body });
      const live = {
        ...PROJECT,
        status: url.endsWith('unpublish') ? 'draft' : 'published',
        ...body,
      };
      return (options.publish ?? (() => json(200, { data: live })))(body);
    }
    if (init?.method === 'PUT' || init?.method === 'DELETE') {
      sent.push({ url, body: { method: init.method, ...body } });
      return new Response(null, { status: 204 });
    }
    if (url.includes('/media/') && url.endsWith('/url')) {
      return json(200, {
        data: { url: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', expiresAt: '' },
      });
    }
    if (url.endsWith('/me/projects')) return json(200, { data: options.mine ?? [] });
    if (
      ['/archive', '/unarchive', '/restore'].some((end) => url.endsWith(end)) ||
      (init?.method === 'DELETE' && url.endsWith(`/projects/${ID}`))
    ) {
      sent.push({ url, body: { method: init?.method, ...body } });
      return options.lifecycle?.(url, init?.method ?? 'GET', body) ?? json(200, { data: PROJECT });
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

const section = (name: string) =>
  screen.getByRole('heading', { level: 2, name }).closest('section') as HTMLElement;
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
    // The editor is a lazy chunk: allow for a busy machine (it timed out at 1 s twice, D-327).
    await waitFor(() => expect(router.state.location.pathname).toBe(`/projects/${ID}/edit`), SLOW);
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

  it('a conflict opens the side-by-side review; "Keep mine" saves over the new version', async () => {
    let calls = 0;
    const theirs = { ...PROJECT, title: 'Soil sensors (theirs)' };
    const { sent } = open(`/projects/${ID}/edit`, {
      patch: () =>
        calls++ === 0
          ? json(409, {
              error: {
                code: 'EDIT_CONFLICT',
                message: 'x',
                requestId: 'r',
                details: {
                  current: { ...basicsOf(theirs) },
                  currentVersion: 3,
                },
              },
            })
          : json(200, { data: PROJECT }),
    });
    await screen.findByLabelText('Project name', {}, SLOW);
    set('Project name', 'Soil sensors (mine)');
    fireEvent.click(screen.getAllByRole('button', { name: 'Save changes' })[0]!);
    const dialog = await screen.findByRole('dialog', { name: 'Someone else saved this section' });
    expect(within(dialog).getByText('Soil sensors (mine)')).toBeTruthy();
    expect(within(dialog).getByText('Soil sensors (theirs)')).toBeTruthy();
    expect(field('Project name').value).toBe('Soil sensors (mine)');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Keep mine' }));
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]!.body).toMatchObject({
      expectedVersion: 3,
      fields: { title: 'Soil sensors (mine)' },
    });
  });

  it('"Keep saved version" replaces the form with theirs', async () => {
    const theirs = { ...PROJECT, title: 'Soil sensors (theirs)' };
    open(`/projects/${ID}/edit`, {
      patch: () =>
        json(409, {
          error: {
            code: 'EDIT_CONFLICT',
            message: 'x',
            requestId: 'r',
            details: { current: basicsOf(theirs), currentVersion: 3 },
          },
        }),
    });
    await screen.findByLabelText('Project name', {}, SLOW);
    set('Project name', 'Soil sensors (mine)');
    fireEvent.click(screen.getAllByRole('button', { name: 'Save changes' })[0]!);
    const dialog = await screen.findByRole('dialog', {}, SLOW);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Keep saved version' }));
    await waitFor(() => expect(field('Project name').value).toBe('Soil sensors (theirs)'));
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

  it('shows the seven sections in order', async () => {
    open(`/projects/${ID}/edit`);
    await ready();
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Basics',
      'Details',
      'Location',
      'Support and impact',
      'Skills',
      'Links',
      'Images and documents',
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

  it('links: one visible "Links" label; the group keeps its name for screen readers (D-318)', async () => {
    open(`/projects/${ID}/edit`);
    await ready();
    const links = section('Links');
    expect(within(links).getAllByText('Links', { exact: true })).toHaveLength(2);
    expect(within(links).getByText('Links', { selector: 'legend' }).className).toBe('sr-only');
    expect(within(links).getByRole('group', { name: 'Links' })).toBeTruthy();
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

describe('[UI-05] autosave (S11)', () => {
  const ready = () => screen.findByLabelText('Problem', {}, SLOW);

  it('saves changed sections every 30 seconds, without a checkpoint, and shows the time', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const { sent } = open(`/projects/${ID}/edit`);
    await ready();
    vi.advanceTimersByTime(30_000);
    expect(sent).toHaveLength(0); // nothing changed
    set('Problem', 'Farmers water too much.');
    vi.advanceTimersByTime(30_000);
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]!.url).toContain('/sections/details');
    expect(sent[0]!.body).toMatchObject({ checkpoint: false });
    expect(await screen.findByText(/^Saved at /)).toBeTruthy();
    // Saved, so nothing is left to send at the next tick.
    vi.advanceTimersByTime(30_000);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(sent).toHaveLength(1);
  });

  it('saves with a checkpoint when focus leaves the section', async () => {
    const { sent } = open(`/projects/${ID}/edit`);
    await ready();
    set('Problem', 'Farmers water too much.');
    fireEvent.blur(field('Problem'), { relatedTarget: field('Country') });
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]!.body).toMatchObject({ checkpoint: true });
  });

  it('offline: says so, keeps the copy, and saves when the connection returns', async () => {
    let offline = true;
    const { sent } = open(`/projects/${ID}/edit`, {
      patch: () => {
        if (offline) throw new TypeError('Failed to fetch');
        return json(200, { data: PROJECT });
      },
    });
    await ready();
    set('Problem', 'Farmers water too much.');
    fireEvent.click(within(section('Details')).getByRole('button', { name: 'Save changes' }));
    expect(
      await screen.findByText(/You’re offline. Your changes are kept on this device/),
    ).toBeTruthy();
    await waitFor(() => expect([...stored.keys()]).toContain(`project:${ID}:details`));
    offline = false;
    window.dispatchEvent(new Event('online'));
    await waitFor(() => expect(sent).toHaveLength(2));
    await waitFor(() => expect(stored.size).toBe(0)); // the server has it now
  });

  it('offers to restore changes kept on this device', async () => {
    stored.set(`project:${ID}:details`, {
      values: {
        problem: 'Typed before the tab closed.',
        solution: '',
        targetUsers: '',
        evidence: '',
      },
      version: 0,
      at: Date.now(),
    });
    const { sent } = open(`/projects/${ID}/edit`);
    await ready();
    fireEvent.click(await screen.findByRole('button', { name: 'Restore changes' }));
    expect(field('Problem').value).toBe('Typed before the tab closed.');
    fireEvent.click(within(section('Details')).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]!.body).toMatchObject({ fields: { problem: 'Typed before the tab closed.' } });
  });
});

describe('[PRJ-04] images and documents (S12)', () => {
  const media = (id: string, kind: 'image' | 'document', filename: string, position: number) => ({
    id,
    kind,
    filename,
    mime: kind === 'image' ? 'image/webp' : 'application/pdf',
    sizeBytes: 1000,
    width: kind === 'image' ? 800 : null,
    height: kind === 'image' ? 400 : null,
    position,
  });
  const WITH_FILES = {
    ...PROJECT,
    coverMediaId: 'm1',
    media: [
      media('m1', 'image', 'field.jpg', 0),
      media('m2', 'image', 'sensor.jpg', 1),
      media('d1', 'document', 'plan.pdf', 2),
    ],
  };
  const ready = () =>
    screen.findByRole('heading', { level: 2, name: 'Images and documents' }, SLOW);
  const choose = (file: File) => {
    const input = section('Images and documents').querySelector('input[type=file]')!;
    fireEvent.change(input, { target: { files: [file] } });
  };

  it('lists files with counts and the cover', async () => {
    open(`/projects/${ID}/edit`, { project: json(200, { data: WITH_FILES }) });
    await ready();
    const files = within(section('Images and documents'));
    expect(files.getByText('Images (2 of 10)')).toBeTruthy();
    expect(files.getByText('Documents (1 of 3)')).toBeTruthy();
    expect(files.getByText('Cover')).toBeTruthy();
    expect(files.getAllByRole('button', { name: 'Set as cover' })).toHaveLength(1); // sensor.jpg only
  });

  it('moves, sets the cover and deletes after a confirmation', async () => {
    const { sent } = open(`/projects/${ID}/edit`, { project: json(200, { data: WITH_FILES }) });
    await ready();
    const files = within(section('Images and documents'));
    fireEvent.click(files.getByRole('button', { name: 'Move sensor.jpg up' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ body: { method: 'PUT', mediaIds: ['m2', 'm1', 'd1'] } });
    fireEvent.click(files.getByRole('button', { name: 'Set as cover' }));
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]).toMatchObject({ body: { method: 'PUT', mediaId: 'm2' } });
    fireEvent.click(files.getByRole('button', { name: 'Delete plan.pdf' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete this file?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete file' }));
    await waitFor(() => expect(sent).toHaveLength(3));
    expect(sent[2]!.url).toContain('/media/d1');
    expect(sent[2]!.body).toMatchObject({ method: 'DELETE' });
  });

  it('checks the type, the size and the limits before uploading', async () => {
    const full = {
      ...WITH_FILES,
      media: [0, 1, 2].map((i) => media(`d${i}`, 'document', `d${i}.pdf`, i)),
    };
    open(`/projects/${ID}/edit`, { project: json(200, { data: full }) });
    await ready();
    choose(new File(['x'], 'setup.exe', { type: 'application/x-msdownload' }));
    expect(await screen.findByText(/setup.exe can’t be added/)).toBeTruthy();
    const big = new File(['x'], 'big.png', { type: 'image/png' });
    Object.defineProperty(big, 'size', { value: 11 * 1024 * 1024 });
    choose(big);
    expect(await screen.findByText('This file is too large. Choose one under 10 MB.')).toBeTruthy();
    choose(new File(['%PDF'], 'four.pdf', { type: 'application/pdf' }));
    expect(
      await screen.findByText(
        'This project already has the most files allowed: 10 images and 3 documents.',
      ),
    ).toBeTruthy();
  });

  it('archived: files are shown but cannot be changed', async () => {
    open(`/projects/${ID}/edit`, {
      project: json(200, { data: { ...WITH_FILES, status: 'archived' } }),
    });
    await ready();
    const files = within(section('Images and documents'));
    expect(files.getByText('field.jpg')).toBeTruthy();
    expect(files.queryByRole('button')).toBeNull();
  });
});

describe('[PRJ-06, PRJ-07] publishing (S13)', () => {
  const ready = () => screen.findByRole('heading', { level: 1, name: 'Edit project' }, SLOW);
  const openDialog = async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Publish project' }));
    return within(await screen.findByRole('dialog', { name: 'Publish project' }));
  };

  it('needs a level, nothing preselected; Private needs no notice', async () => {
    const { sent } = open(`/projects/${ID}/edit`);
    await ready();
    const dialog = await openDialog();
    expect(
      dialog.getAllByRole('radio').every((r) => r.getAttribute('aria-checked') === 'false'),
    ).toBe(true);
    fireEvent.click(dialog.getByRole('button', { name: 'Publish project' }));
    expect(await dialog.findByText('Choose who can see your project.')).toBeTruthy();
    fireEvent.click(dialog.getByRole('radio', { name: 'Private' }));
    expect(dialog.queryByText('Read the IP notice')).toBeNull();
    fireEvent.click(dialog.getByRole('button', { name: 'Publish project' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ body: { visibility: 'private' } });
    expect(sent[0]!.body).not.toHaveProperty('ipNoticeAcknowledged');
  });

  it('Invited shows the notice without a checkbox; Members needs the box ticked', async () => {
    const { sent } = open(`/projects/${ID}/edit`);
    await ready();
    const dialog = await openDialog();
    fireEvent.click(dialog.getByRole('radio', { name: 'Invited people' }));
    expect(dialog.getByRole('link', { name: 'Read the IP notice' }).getAttribute('href')).toBe(
      '/legal/ip',
    );
    expect(dialog.queryByRole('checkbox')).toBeNull();
    fireEvent.click(dialog.getByRole('radio', { name: 'Members only' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Publish project' }));
    expect(await dialog.findByText(/tick the box/)).toBeTruthy();
    expect(sent).toHaveLength(0);
    fireEvent.click(
      dialog.getByRole('checkbox', {
        name: 'I understand that public disclosure may affect patent rights',
      }),
    );
    fireEvent.click(dialog.getByRole('button', { name: 'Publish project' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]!.body).toEqual({ visibility: 'members', ipNoticeAcknowledged: true });
    expect(await screen.findByText('Visible to: Members only')).toBeTruthy();
  });

  it('missing required fields are named', async () => {
    open(`/projects/${ID}/edit`, {
      publish: () =>
        json(422, {
          error: {
            code: 'PROJECT_INCOMPLETE',
            message: 'x',
            requestId: 'r',
            details: { missing: ['summary', 'stage'] },
          },
        }),
    });
    await ready();
    const dialog = await openDialog();
    fireEvent.click(dialog.getByRole('radio', { name: 'Private' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Publish project' }));
    expect(await dialog.findByText(/Missing: One-line summary, Stage./)).toBeTruthy();
  });

  it('[ACC-03] an unconfirmed email sees "Verify your email to publish"', async () => {
    open(`/projects/${ID}/edit`, { verified: false });
    await ready();
    expect(screen.getByText('Verify your email to publish')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Publish project' })).toBeNull();
  });

  it('published: change visibility asks for the notice only when the server does; unpublish', async () => {
    let first = true;
    const live = { ...PROJECT, status: 'published', visibility: 'invited' };
    const { sent } = open(`/projects/${ID}/edit`, {
      project: json(200, { data: live }),
      publish: (body) => {
        if (first && !body.ipNoticeAcknowledged && body.visibility === 'public_summary') {
          first = false;
          return json(422, {
            error: {
              code: 'IP_NOTICE_REQUIRED',
              message: 'x',
              requestId: 'r',
              details: { noticeVersion: '0' },
            },
          });
        }
        return json(200, { data: { ...live, ...body } });
      },
    });
    await ready();
    expect(screen.getByText('Visible to: Invited people')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Change visibility' }));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Change who can see this project' }),
    );
    expect(dialog.getByRole('radio', { name: 'Invited people' }).getAttribute('aria-checked')).toBe(
      'true',
    );
    fireEvent.click(dialog.getByRole('radio', { name: 'Public summary' }));
    expect(dialog.queryByRole('checkbox')).toBeNull(); // not asked up front when changing
    fireEvent.click(dialog.getByRole('button', { name: 'Change visibility' }));
    fireEvent.click(await dialog.findByRole('checkbox'));
    fireEvent.click(dialog.getByRole('button', { name: 'Change visibility' }));
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]!.body).toEqual({ visibility: 'public_summary', ipNoticeAcknowledged: true });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Unpublish' }));
    await waitFor(() => expect(sent).toHaveLength(3));
    expect(sent[2]!.url.endsWith('/unpublish')).toBe(true);
  });
});

describe('[PRJ-01, D-i] archive, delete, restore and My projects (S14)', () => {
  const ME = sessionFor('member').user!.id;
  const MINE = { ...PROJECT, owner: { id: ME, displayName: 'Hanna Girma' } };
  const ready = () => screen.findByRole('heading', { level: 1, name: 'Edit project' }, SLOW);

  it('only the owner sees the actions; archive a published project', async () => {
    const { sent } = open(`/projects/${ID}/edit`, {
      project: json(200, { data: { ...MINE, status: 'published', visibility: 'members' } }),
    });
    await ready();
    fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]!.url.endsWith('/archive')).toBe(true);
    cleanup();
    open(`/projects/${ID}/edit`); // owned by someone else
    await ready();
    expect(screen.queryByRole('button', { name: 'Delete project' })).toBeNull();
  });

  it('delete needs the name typed exactly, then opens the Deleted tab', async () => {
    const { sent, router } = open(`/projects/${ID}/edit`, {
      project: json(200, { data: MINE }),
      lifecycle: () => new Response(null, { status: 204 }),
    });
    await ready();
    expect(screen.queryByRole('button', { name: 'Archive' })).toBeNull(); // drafts can't be archived
    fireEvent.click(screen.getByRole('button', { name: 'Delete project' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Delete this project?' }));
    const confirm = dialog.getByRole('button', { name: 'Delete project' }) as HTMLButtonElement;
    const name = dialog.getByLabelText(/Type the project name to confirm/);
    fireEvent.change(name, { target: { value: 'soil sensors' } });
    expect(confirm.disabled).toBe(true);
    fireEvent.change(name, { target: { value: 'Soil sensors' } });
    fireEvent.click(confirm);
    await waitFor(() => expect(router.state.location.pathname).toBe('/projects/mine'));
    expect(router.state.location.search).toBe('?tab=deleted');
    expect(sent[0]!.body).toEqual({ method: 'DELETE', confirmTitle: 'Soil sensors' });
  });

  const row = (over: Record<string, unknown>) => ({
    id: ID,
    title: 'Soil sensors',
    status: 'draft',
    visibility: 'private',
    updatedAt: new Date().toISOString(),
    deleted: false,
    restoreUntil: null,
    ...over,
  });

  it('My projects: tabs by status; deleted ones with days left and Restore', async () => {
    const until = new Date(Date.now() + 12.5 * 86_400_000).toISOString();
    const { sent } = open('/projects/mine', {
      mine: [row({}), row({ id: 'p2', title: 'Water meters', deleted: true, restoreUntil: until })],
    });
    expect(await screen.findByRole('link', { name: 'Soil sensors' }, SLOW)).toBeTruthy();
    expect(screen.queryByText('Water meters')).toBeNull();
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Deleted' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Deleted' }));
    expect(await screen.findByText('13 days left to restore')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Water meters' })).toBeNull(); // not editable while deleted
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]!.url.endsWith('/restore')).toBe(true);
  });

  it('a restore after the window shows the reason', async () => {
    open('/projects/mine?tab=deleted', {
      mine: [row({ deleted: true, restoreUntil: new Date().toISOString() })],
      lifecycle: () =>
        json(410, { error: { code: 'RESTORE_EXPIRED', message: 'x', requestId: 'r' } }),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Restore' }, SLOW));
    expect(await screen.findByText(/more than 30 days ago/)).toBeTruthy();
  });

  it('empty tabs say what will appear', async () => {
    open('/projects/mine?tab=archived');
    expect(await screen.findByText('No archived projects', {}, SLOW)).toBeTruthy();
  });
});

describe('[PRJ-06] the project page (S15)', () => {
  const ME = sessionFor('member').user!.id;
  const notFound = () => failure(404, 'PROJECT_NOT_FOUND');
  const SUMMARY = {
    access: 'summary',
    id: ID,
    title: 'Soil sensors',
    summary: 'Cheap soil moisture sensors.',
    type: 'startup',
    stage: 'idea',
    primarySector: 'agritech',
    extraSectors: [],
    countryCode: 'ET',
    city: 'Hawassa',
    supportNeeded: ['co_founder'],
    owner: { id: 'o', displayName: 'Hanna Girma' },
    coverUrl: null,
    coverMediaId: null,
    status: 'published',
    publishedAt: new Date().toISOString(),
  };
  const robots = () => document.head.querySelector('meta[name=robots]');

  it('[SRS] a visitor gets one sign-in prompt for any hidden or unknown project', async () => {
    open(`/projects/${ID}`, { visitor: true, project: notFound() });
    expect(
      await screen.findByRole('heading', { name: 'Sign in to view this project' }, SLOW),
    ).toBeTruthy();
    const link = within(screen.getByRole('main')).getByRole('link', { name: 'Sign in' });
    expect(link.getAttribute('href')).toContain(encodeURIComponent(`/projects/${ID}`));
    expect(robots()).not.toBeNull();
  });

  it('a visitor of a Public summary project sees the summary only, indexable', async () => {
    open(`/projects/${ID}`, { visitor: true, project: json(200, { data: SUMMARY }) });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Soil sensors' }, SLOW),
    ).toBeTruthy();
    expect(screen.getByText('Hawassa, Ethiopia')).toBeTruthy();
    expect(screen.getByText('Co-founder')).toBeTruthy();
    expect(screen.getByText('Sign in to see the full project, its files and links.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Follow' })).toBeNull();
    expect(robots()).toBeNull();
  });

  it('[SRS] a member without access sees "This project is private" and nothing else', async () => {
    open(`/projects/${ID}`, { project: failure(403, 'PROJECT_PRIVATE') });
    expect(
      await screen.findByRole('heading', { name: 'This project is private' }, SLOW),
    ).toBeTruthy();
    expect(screen.queryByText('Soil sensors')).toBeNull();
  });

  it('a member on an unknown or deleted project gets the not-found page', async () => {
    open(`/projects/${ID}`, { project: notFound() });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Page not found' }, SLOW),
    ).toBeTruthy();
  });

  it('the full project: details, files, Follow for members, Edit for the team; no badges', async () => {
    const full = {
      ...PROJECT,
      status: 'archived',
      visibility: 'members',
      problem: 'Farmers water by guesswork.',
      impactTags: ['sdg_02_zero_hunger'],
      skills: ['Embedded systems'],
      links: [{ label: 'Prototype', url: 'https://example.com' }],
      media: [
        {
          id: 'm1',
          kind: 'image',
          filename: 'field.jpg',
          mime: 'image/webp',
          sizeBytes: 1,
          width: 8,
          height: 4,
          position: 0,
        },
        {
          id: 'd1',
          kind: 'document',
          filename: 'plan.pdf',
          mime: 'application/pdf',
          sizeBytes: 1,
          width: null,
          height: null,
          position: 1,
        },
      ],
      sectionVersions: undefined,
      myPermission: undefined,
      following: false,
    };
    const { sent } = open(`/projects/${ID}`, { project: json(200, { data: full }) });
    expect(await screen.findByText('Farmers water by guesswork.', {}, SLOW)).toBeTruthy();
    expect(screen.getByText('Archived')).toBeTruthy();
    expect(screen.getByText('Zero hunger')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Prototype' }).getAttribute('rel')).toContain(
      'nofollow',
    );
    expect(screen.getByRole('button', { name: 'Open field.jpg' })).toBeTruthy();
    expect(await screen.findByRole('link', { name: 'Download plan.pdf' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Edit project' })).toBeNull();
    expect(document.body.textContent).not.toMatch(/invest now|valuation|verified|price/i);
    fireEvent.click(screen.getByRole('button', { name: 'Follow' }));
    await waitFor(() =>
      expect(sent.some((r) => r.url.endsWith(`/follows/project/${ID}`))).toBe(true),
    );
    cleanup();
    open(`/projects/${ID}`, {
      project: json(200, { data: { ...PROJECT, owner: { id: ME, displayName: 'Me' } } }),
    });
    expect(await screen.findByRole('link', { name: 'Edit project' }, SLOW)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Follow' })).toBeNull();
  });
});
