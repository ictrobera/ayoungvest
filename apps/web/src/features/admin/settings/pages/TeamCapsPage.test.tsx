import type { TeamCapStatus } from '@ayoungvest/shared';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { renderApp, setupAppTest } from '../../../../test/render-app';
import { sessionFor } from '../../../../test/session';

import { TeamCapsPage } from './TeamCapsPage';

import { ToastHost } from '@/shared/ui/toast';

// Admin → Settings → Team caps (PP1.13-S05b; P1.7 A-8; D-582 answer 4, D-584): find a project by
// its link or ID, its cap and team size, a cap of its own or the default with a reason, the
// below-size note, field problems with nothing sent, and a project that isn't there.

beforeAll(async () => {
  await setupAppTest();
  await Promise.all([import('sonner'), import('@/shared/ui/sonner')]); // lazy toast chunks
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const ID = '0193a6b2-7c1d-7e00-8a00-00000000abcd';
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const notFound = () =>
  json({ error: { code: 'PROJECT_NOT_FOUND', message: 'x', requestId: 'r' } }, 404);

const STATUS: TeamCapStatus = {
  projectId: ID,
  title: 'Soil sensors',
  status: 'published',
  override: null,
  defaultCap: 50,
  cap: 50,
  members: 6,
  pendingInvitations: 2,
};

type Put = { cap: number | null; reason: string };

function serve({
  status = STATUS as TeamCapStatus | null,
  path = '/admin/settings/team-caps',
} = {}) {
  const puts: Put[] = [];
  let current = status;
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(String(input), 'http://x');
    if (url.pathname.endsWith('/auth/session')) return json({ data: sessionFor('admin') });
    if (url.pathname.endsWith(`/admin/projects/${ID}/team-cap`)) {
      if (!current) return notFound();
      if (init?.method === 'PUT') {
        const body = JSON.parse(String(init.body)) as Put;
        puts.push(body);
        current = { ...current, override: body.cap, cap: body.cap ?? current.defaultCap };
        return json({ data: { cap: body.cap } });
      }
      return json({ data: current });
    }
    return notFound();
  });
  renderApp(
    <>
      <ToastHost />
      <TeamCapsPage />
    </>,
    { path },
  );
  return puts;
}
const find = (text: string) => {
  fireEvent.change(screen.getByLabelText('Project link or ID'), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: 'Find project' }));
};
const card = () => screen.findByRole('heading', { level: 2, name: 'Soil sensors' });
const reason = (text: string) =>
  fireEvent.change(screen.getByLabelText('Reason'), { target: { value: text } });
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save cap' }));
const term = (name: string) => screen.getByText(name).nextElementSibling?.textContent;

describe('Team caps', () => {
  it('finds a project from its link and shows its cap and team size', async () => {
    serve();
    expect(screen.getByRole('heading', { level: 1, name: 'Team caps' })).toBeTruthy();
    find(`https://ayoungvest.example/projects/${ID}/team`);
    await card();
    expect(term('Status')).toBe('Published');
    expect(term('Current cap')).toBe('50 Default');
    expect(term('Members')).toBe('6');
    expect(term('Pending invitations')).toBe('2');
    expect(screen.getByRole('link', { name: 'Open project' }).getAttribute('href')).toBe(
      `/projects/${ID}`,
    );
    expect(
      screen.getByRole('radio', { name: 'Use the default (50)' }).getAttribute('aria-checked'),
    ).toBe('true');
  });

  it('opens the project in the URL and sets a cap of its own with a reason', async () => {
    const puts = serve({ path: `/admin/settings/team-caps?project=${ID}` });
    await card();
    fireEvent.click(screen.getByRole('radio', { name: 'Set a cap for this project' }));
    fireEvent.change(screen.getByLabelText('Cap'), { target: { value: '80' } });
    reason('Large cohort this term');
    save();
    expect(await screen.findByText('Team cap saved.')).toBeTruthy();
    expect(puts).toEqual([{ cap: 80, reason: 'Large cohort this term' }]);
    await waitFor(() => expect(term('Current cap')).toBe('80 Set for this project'));
  });

  it('goes back to the default by sending no cap', async () => {
    const puts = serve({
      status: { ...STATUS, override: 80, cap: 80 },
      path: `/admin/settings/team-caps?project=${ID}`,
    });
    await card();
    expect(term('Current cap')).toBe('80 Set for this project');
    fireEvent.click(screen.getByRole('radio', { name: 'Use the default (50)' }));
    reason('Cohort finished');
    save();
    await waitFor(() => expect(puts).toEqual([{ cap: null, reason: 'Cohort finished' }]));
  });

  it('notes a cap below the team’s size', async () => {
    serve({ path: `/admin/settings/team-caps?project=${ID}` });
    await card();
    fireEvent.click(screen.getByRole('radio', { name: 'Set a cap for this project' }));
    fireEvent.change(screen.getByLabelText('Cap'), { target: { value: '5' } });
    expect(screen.getByText(/This is below the team’s current size/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Cap'), { target: { value: '8' } });
    expect(screen.queryByText(/This is below the team’s current size/)).toBeNull();
  });

  it('shows problems next to the fields and sends nothing', async () => {
    const puts = serve({ path: `/admin/settings/team-caps?project=${ID}` });
    await card();
    fireEvent.click(screen.getByRole('radio', { name: 'Set a cap for this project' }));
    fireEvent.change(screen.getByLabelText('Cap'), { target: { value: '1001' } });
    reason('Big');
    save();
    expect(screen.getByText('Enter a whole number from 1 to 1000.')).toBeTruthy();
    expect(screen.getByText('Write at least 5 characters.')).toBeTruthy();
    expect(puts).toEqual([]);
  });

  it('says so when the input has no project, or the project isn’t there', async () => {
    serve({ status: null });
    find('Soil sensors');
    expect(screen.getByText('Paste a project link or ID.')).toBeTruthy();
    find(ID);
    expect(await screen.findByText('We couldn’t find this project.')).toBeTruthy();
    expect(screen.queryByText('Paste a project link or ID.')).toBeNull();
  });
});
