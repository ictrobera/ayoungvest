import type {
  JoinRequestDto,
  JoinStatusDto,
  MyInvitationDto,
  OwnershipOfferDto,
  PersonResultDto,
  ProjectDto,
  TeamInvitationDto,
  TeamMemberDto,
} from '@ayoungvest/shared';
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

// PP1.7-S08 (PRJ-10, PRJ-11, A-9, D-b, D-g): "Request to join", the team page's requests panel and
// the accepting switch.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
vi.setConfig({ testTimeout: 20_000 });
const SLOW = { timeout: 15_000 };
const ID = '0190a000-0000-7000-8000-000000000001';

const PROJECT = {
  access: 'full',
  id: ID,
  title: 'Soil sensors',
  summary: 'Sensors.',
  type: 'startup',
  stage: 'idea',
  primarySector: 'agritech',
  extraSectors: [],
  countryCode: null,
  city: null,
  supportNeeded: [],
  owner: { id: 'u-owner', displayName: 'Abebe' },
  coverUrl: null,
  status: 'published',
  visibility: 'members',
  publishedAt: '2026-11-01T00:00:00.000Z',
  problem: null,
  solution: null,
  targetUsers: null,
  evidence: null,
  impactTags: [],
  skills: [],
  links: [],
  media: [],
  following: false,
  acceptingJoinRequests: true,
} as unknown as ProjectDto;

const REQUEST: JoinRequestDto = {
  id: 'r1',
  member: { id: 'u-hana', displayName: 'Hana', avatarUrl: null },
  roleTitle: 'Hardware engineer',
  message: 'I build sensors.',
  status: 'pending',
  createdAt: '2026-11-01T00:00:00.000Z',
  expiresAt: '2026-12-01T00:00:00.000Z',
  respondedAt: null,
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const failure = (status: number, code: string, details?: Record<string, unknown>) =>
  json(status, { error: { code, message: code, requestId: 'r', ...(details ? { details } : {}) } });

function open(
  path: string,
  options: {
    project?: Partial<ProjectDto>;
    status?: JoinStatusDto;
    requests?: JoinRequestDto[];
    answer?: () => Response;
    members?: TeamMemberDto[];
    people?: PersonResultDto[];
    invitations?: TeamInvitationDto[];
    offer?: OwnershipOfferDto | null;
    mine?: MyInvitationDto[];
    offers?: OwnershipOfferDto[];
    ask?: () => Response;
  } = {},
) {
  const sent: { url: string; method: string; body: Record<string, unknown> }[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    if (url.endsWith('/auth/session')) return json(200, { data: sessionFor('member') });
    if (method !== 'GET') sent.push({ url, method, body });
    if (url.endsWith('/my-join-status')) {
      return json(200, {
        data: options.status ?? {
          state: 'can_request',
          requestId: null,
          until: null,
          declineNote: null,
        },
      });
    }
    if (url.endsWith('/join-requests') && method === 'POST') {
      return (options.ask ?? (() => json(201, { data: { id: 'r9' } })))();
    }
    if (url.includes('/join-requests?status=pending'))
      return json(200, { data: options.requests ?? [] });
    if (url.includes('/join-requests?status=history')) return json(200, { data: [] });
    if (url.includes('/join-requests/') && method === 'POST') {
      return (options.answer ?? (() => new Response(null, { status: 204 })))();
    }
    if (url.endsWith('/me/invitations')) return json(200, { data: options.mine ?? [] });
    if (url.endsWith('/me/ownership-offers')) return json(200, { data: options.offers ?? [] });
    if (/\/(invitations|ownership-offers)\/[^/]+\/accept$/.test(url)) {
      return json(200, { data: { projectId: ID } });
    }
    if (/\/(invitations|ownership-offers)\/[^/]+\/decline$/.test(url)) {
      return new Response(null, { status: 204 });
    }
    if (url.includes('/search/people')) {
      const people = options.people ?? [];
      return json(200, { data: { data: people, total: people.length, page: 1 } });
    }
    if (url.endsWith('/invitations/by-email')) {
      return json(202, { data: { status: 'sent_if_eligible' } });
    }
    if (url.includes('/invitations?status=pending'))
      return json(200, { data: options.invitations ?? [] });
    if (url.includes('/invitations?status=history')) return json(200, { data: [] });
    if (url.endsWith('/invitations') && method === 'POST') return json(201, { data: { id: 'i9' } });
    if (url.endsWith('/ownership-offer')) return json(200, { data: options.offer ?? null });
    if (url.endsWith('/ownership-offers') && method === 'POST')
      return json(201, { data: { id: 'o9' } });
    if (url.includes('/ownership-offers/')) return new Response(null, { status: 204 });
    if (url.includes('/invitations/')) return new Response(null, { status: 204 });
    if (url.endsWith('/members')) return json(200, { data: options.members ?? [] });
    if (url.includes('/members/')) return new Response(null, { status: 204 });
    if (url.endsWith('/accepting-join-requests'))
      return json(200, { data: { accepting: body.accepting } });
    if (method === 'DELETE') return new Response(null, { status: 204 });
    if (url.endsWith(`/projects/${ID}`))
      return json(200, { data: { ...PROJECT, ...options.project } });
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

describe('[PRJ-10, A-9] Request to join', () => {
  it('asks for a role, then sends the request with the optional message', async () => {
    const { sent } = open(`/projects/${ID}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Request to join' }, SLOW));
    const dialog = await screen.findByRole('dialog', { name: 'Request to join Soil sensors' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send request' }));
    expect(await within(dialog).findByText('Fill in this field.')).toBeTruthy();
    expect(sent).toHaveLength(0);
    fireEvent.change(within(dialog).getByLabelText('Your role'), { target: { value: 'Designer' } });
    fireEvent.change(within(dialog).getByLabelText('Message (optional)'), {
      target: { value: 'Hi' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send request' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]!.body).toEqual({ roleTitle: 'Designer', message: 'Hi' });
  });

  it('pending: withdraw; after a decline: the reopening date and the note; switched off: the notice', async () => {
    open(`/projects/${ID}`, {
      status: { state: 'pending', requestId: 'r1', until: null, declineNote: null },
    });
    expect(await screen.findByRole('button', { name: 'Withdraw request' }, SLOW)).toBeTruthy();
    cleanup();
    open(`/projects/${ID}`, {
      status: {
        state: 'cooldown',
        requestId: null,
        until: '2026-12-11T09:00:00.000Z',
        declineNote: 'We need a lead first.',
      },
    });
    expect(await screen.findByText(/You can ask to join again after/, {}, SLOW)).toBeTruthy();
    expect(screen.getByText('Note from the team: We need a lead first.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Request to join' })).toBeNull();
    cleanup();
    open(`/projects/${ID}`, {
      status: { state: 'not_accepting', requestId: null, until: null, declineNote: null },
    });
    expect(await screen.findByText('Not accepting requests right now', {}, SLOW)).toBeTruthy();
  });

  it('teammates see Edit and, for owners and admins, Team instead', async () => {
    open(`/projects/${ID}`, {
      project: {
        myPermission: 'admin',
        sectionVersions: {} as NonNullable<ProjectDto['sectionVersions']>,
      },
    });
    expect(await screen.findByRole('link', { name: 'Team' }, SLOW)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Request to join' })).toBeNull();
  });
});

describe('[PRJ-10, PRJ-11, D-b] the requests panel', () => {
  const asOwner = { project: { myPermission: 'owner' as const }, requests: [REQUEST] };

  it('accept, and the cap message when the team is full', async () => {
    const { sent } = open(`/projects/${ID}/team?tab=requests`, {
      ...asOwner,
      answer: () => failure(409, 'TEAM_FULL', { cap: 50 }),
    });
    expect(await screen.findByText('Hardware engineer', {}, SLOW)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    expect(
      await screen.findByText('This team has reached the maximum of 50 members.'),
    ).toBeTruthy();
    expect(sent.at(-1)!.url).toContain('/join-requests/r1/accept');
  });

  it('decline with an optional, short note', async () => {
    const { sent } = open(`/projects/${ID}/team?tab=requests`, asOwner);
    fireEvent.click(await screen.findByRole('button', { name: 'Decline' }, SLOW));
    const dialog = await screen.findByRole('dialog', { name: 'Decline Hana’s request?' });
    expect(within(dialog).getByText(/Keep it short and polite/)).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('Note (optional)'), {
      target: { value: 'Not now' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Decline' }));
    await waitFor(() => expect(sent.at(-1)!.url).toContain('/join-requests/r1/decline'));
    expect(sent.at(-1)!.body).toEqual({ note: 'Not now' });
  });

  it('[D-g] switching off asks keep or close (keep by default)', async () => {
    const { sent } = open(`/projects/${ID}/team?tab=requests`, asOwner);
    fireEvent.click(await screen.findByRole('switch', { name: 'Accepting join requests' }, SLOW));
    const dialog = await screen.findByRole('dialog', { name: 'Stop accepting join requests?' });
    expect(
      within(dialog)
        .getByRole('radio', { name: 'Keep reviewing them' })
        .getAttribute('aria-checked'),
    ).toBe('true');
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Close them' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Stop accepting' }));
    await waitFor(() =>
      expect(sent.at(-1)!.body).toEqual({ accepting: false, closePending: true }),
    );
  });

  it('people who are not on the team get "not found"', async () => {
    open(`/projects/${ID}/team`); // the base project has no myPermission
    expect(
      await screen.findByRole('heading', { name: /couldn’t find this page|Page not found/i }, SLOW),
    ).toBeTruthy();
  });
});

// PP1.7-S09 (PRJ-11, PRJ-12, D-d, D-f): the Members tab.
const person = (id: string, displayName: string) => ({ id, displayName, avatarUrl: null });
/** A people search result (PP1.9-S09: the invite dialog finds members with people search). */
const found = (userId: string, displayName: string): PersonResultDto => ({
  userId,
  displayName,
  headline: null,
  avatarUrl: null,
  countryCode: null,
  city: null,
  languages: [],
  matchedSkills: [],
  connected: false,
});
const member = (
  id: string,
  name: string,
  permission: TeamMemberDto['permission'],
  extra: Partial<TeamMemberDto> = {},
): TeamMemberDto => ({
  person: person(id, name),
  shownAs: 'person',
  permission,
  roleTitle: null,
  contribution: null,
  joinedAt: '2026-11-01T00:00:00.000Z',
  ...extra,
});
// sessionFor('member') is the signed-in viewer in these tests.
const ME = sessionFor('member').user!.id;
const TEAM = [
  member('u-owner', 'Abebe', 'owner'),
  member('u-sara', 'Sara', 'admin'),
  member('u-hana', 'Hana', 'editor', { roleTitle: 'Hardware lead' }),
];
const row = (name: string) =>
  within(screen.getByText(name, { selector: 'a, span' }).closest('li') as HTMLElement);

describe('[PRJ-12, D-f] the Members tab', () => {
  it('the owner changes a role (Admin offered) and removes someone', async () => {
    const team = [member(ME, 'Me', 'owner'), ...TEAM.slice(1)];
    const { sent } = open(`/projects/${ID}/team`, {
      project: { myPermission: 'owner' },
      members: team,
    });
    expect(await screen.findByText('Hardware lead', {}, SLOW)).toBeTruthy();
    fireEvent.click(row('Hana').getByRole('button', { name: 'Change role' }));
    const dialog = await screen.findByRole('dialog', { name: 'Change Hana’s role' });
    fireEvent.click(within(dialog).getByRole('radio', { name: /^Admin/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(sent.at(-1)!.body).toEqual({ permission: 'admin' }));
    fireEvent.click(row('Sara').getByRole('button', { name: 'Remove from team' }));
    const confirm = await screen.findByRole('dialog', { name: 'Remove Sara from the team?' });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Remove from team' }));
    await waitFor(() => expect(sent.at(-1)).toMatchObject({ method: 'DELETE' }));
    expect(sent.at(-1)!.url).toContain('/members/u-sara');
  });

  it('an admin manages editors, not admins or the owner, and may step down', async () => {
    const team = [...TEAM, member(ME, 'Me', 'admin')];
    const { sent } = open(`/projects/${ID}/team`, {
      project: { myPermission: 'admin' },
      members: team,
    });
    expect(await screen.findByText('Hardware lead', {}, SLOW)).toBeTruthy();
    expect(row('Sara').queryByRole('button')).toBeNull();
    expect(row('Abebe').queryByRole('button')).toBeNull();
    expect(row('Hana').getByRole('button', { name: 'Change role' })).toBeTruthy();
    fireEvent.click(row('Me').getByRole('button', { name: 'Step down as admin' }));
    const dialog = await screen.findByRole('dialog', { name: 'Step down as admin' });
    expect(within(dialog).queryByRole('radio', { name: /^Admin/ })).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(sent.at(-1)!.body).toEqual({ permission: 'editor' }));
  });

  it('a member edits their own role and contribution, and may leave', async () => {
    const team = [...TEAM, member(ME, 'Me', 'member')];
    const { sent, router } = open(`/projects/${ID}/team`, {
      project: { myPermission: 'member' },
      members: team,
    });
    expect(await screen.findByText('Hardware lead', {}, SLOW)).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Join requests' })).toBeNull();
    fireEvent.click(row('Me').getByRole('button', { name: 'Edit my role' }));
    const dialog = await screen.findByRole('dialog', { name: 'Your role on this team' });
    fireEvent.change(within(dialog).getByLabelText('Role'), { target: { value: 'Tester' } });
    fireEvent.change(within(dialog).getByLabelText('What you contribute'), {
      target: { value: 'Field tests' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(sent.at(-1)!.body).toEqual({ roleTitle: 'Tester', contribution: 'Field tests' }),
    );
    fireEvent.click(row('Me').getByRole('button', { name: 'Leave team' }));
    const leave = await screen.findByRole('dialog', { name: 'Leave Soil sensors?' });
    fireEvent.click(within(leave).getByRole('button', { name: 'Leave team' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/projects/${ID}`), SLOW);
  });

  it('the owner is told to hand over ownership first; a blocked teammate has no name or link', async () => {
    const team = [
      member(ME, 'Me', 'owner'),
      { ...member('x', 'x', 'editor'), person: null, shownAs: 'a_team_member' as const },
    ];
    open(`/projects/${ID}/team`, { project: { myPermission: 'owner' }, members: team });
    expect(await screen.findByText('A team member', {}, SLOW)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Leave team' }));
    const dialog = await screen.findByRole('dialog', { name: 'Leave Soil sensors?' });
    expect(within(dialog).getByText(/hand over ownership/)).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: 'Leave team' })).toBeNull();
  });
});

// PP1.7-S10 (PRJ-12, D-c, D-f, D-321, D-334): invitations and the ownership offer.
const INVITATION: TeamInvitationDto = {
  id: 'i1',
  invitee: person('u-dawit', 'Dawit'),
  permission: 'admin',
  roleTitle: null,
  status: 'pending',
  createdAt: '2026-11-01T00:00:00.000Z',
  expiresAt: '2026-12-01T00:00:00.000Z',
};

describe('[PRJ-12, D-321] invitations', () => {
  it('find by name with people search, choose, pick a permission (Admin for the owner) and send', async () => {
    const { sent } = open(`/projects/${ID}/team?tab=invitations`, {
      project: { myPermission: 'owner', visibility: 'invited' },
      people: [found('u-dawit', 'Dawit')],
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Invite member' }, SLOW));
    const dialog = await screen.findByRole('dialog', { name: 'Invite member' });
    expect(within(dialog).getByRole('link', { name: 'Read the IP notice' })).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('Email address or name'), {
      target: { value: 'Daw' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Find' }));
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Choose' }));
    fireEvent.click(within(dialog).getByRole('radio', { name: /^Admin/ }));
    fireEvent.change(within(dialog).getByLabelText('Role (optional)'), {
      target: { value: 'CTO' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send invitation' }));
    await waitFor(() =>
      expect(sent.at(-1)!.body).toEqual({
        inviteeId: 'u-dawit',
        permission: 'admin',
        roleTitle: 'CTO',
      }),
    );
  });

  it('[D-d] by email: the same answer whoever the address belongs to', async () => {
    const { sent } = open(`/projects/${ID}/team?tab=invitations`, {
      project: { myPermission: 'owner' },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Invite member' }, SLOW));
    const dialog = await screen.findByRole('dialog', { name: 'Invite member' });
    const field = within(dialog).getByLabelText('Email address or name');
    fireEvent.change(field, { target: { value: 'dawit@' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Find' }));
    expect(await within(dialog).findByText('Enter a valid email address.')).toBeTruthy();
    fireEvent.change(field, { target: { value: 'dawit@example.com' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Find' }));
    expect(await within(dialog).findByText(/Inviting dawit@example\.com\./)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send invitation' }));
    expect(
      await within(dialog).findByText(
        'Invitation sent if this address belongs to an eligible AyoungVest member.',
      ),
    ).toBeTruthy();
    expect(sent.at(-1)).toMatchObject({
      method: 'POST',
      body: { email: 'dawit@example.com', permission: 'member', roleTitle: '' },
    });
    expect(sent.at(-1)!.url).toContain('/invitations/by-email');
    expect(within(dialog).queryByRole('button', { name: 'Send invitation' })).toBeNull();
    // The footer's Cancel becomes Close (the dialog's own X is named Close too).
    expect(within(dialog).getAllByRole('button', { name: 'Close' })).toHaveLength(2);
    expect(within(dialog).queryByRole('button', { name: 'Cancel' })).toBeNull();
  });

  it('admins: no Admin choice, no NDA tip on other levels, and no revoke for admin invitations', async () => {
    open(`/projects/${ID}/team?tab=invitations`, {
      project: { myPermission: 'admin' },
      invitations: [INVITATION],
      people: [found('u-x', 'Xena')],
    });
    expect(await screen.findByText('Dawit', {}, SLOW)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Revoke invitation' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Invite member' }));
    const dialog = await screen.findByRole('dialog', { name: 'Invite member' });
    expect(within(dialog).queryByRole('link', { name: 'Read the IP notice' })).toBeNull();
    fireEvent.change(within(dialog).getByLabelText('Email address or name'), {
      target: { value: 'Xe' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Find' }));
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Choose' }));
    expect(within(dialog).queryByRole('radio', { name: /^Admin/ })).toBeNull();
  });

  it('the owner revokes a pending invitation', async () => {
    const { sent } = open(`/projects/${ID}/team?tab=invitations`, {
      project: { myPermission: 'owner' },
      invitations: [INVITATION],
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Revoke invitation' }, SLOW));
    await waitFor(() => expect(sent.at(-1)).toMatchObject({ method: 'DELETE' }));
    expect(sent.at(-1)!.url).toContain('/invitations/i1');
  });
});

describe('[D-c] the ownership offer', () => {
  it('the owner offers ownership to a teammate', async () => {
    const team = [member(ME, 'Me', 'owner'), member('u-hana', 'Hana', 'editor')];
    const { sent } = open(`/projects/${ID}/team`, {
      project: { myPermission: 'owner' },
      members: team,
    });
    expect(await screen.findByText('Hana', {}, SLOW)).toBeTruthy();
    fireEvent.click(row('Hana').getByRole('button', { name: 'Offer ownership' }));
    const dialog = await screen.findByRole('dialog', { name: 'Offer ownership to Hana?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Offer ownership' }));
    await waitFor(() => expect(sent.at(-1)!.body).toEqual({ toUserId: 'u-hana' }));
  });

  it('an open offer shows a banner with Cancel offer; admins never see Offer ownership', async () => {
    const offer: OwnershipOfferDto = {
      id: 'o1',
      project: { id: ID, title: 'Soil sensors' },
      from: person(ME, 'Me'),
      to: person('u-hana', 'Hana'),
      createdAt: '2026-11-01T00:00:00.000Z',
      expiresAt: '2026-11-15T00:00:00.000Z',
    };
    const team = [member(ME, 'Me', 'owner'), member('u-hana', 'Hana', 'editor')];
    const { sent } = open(`/projects/${ID}/team`, {
      project: { myPermission: 'owner' },
      members: team,
      offer,
    });
    expect(await screen.findByText(/You offered ownership to Hana/, {}, SLOW)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel offer' }));
    await waitFor(() => expect(sent.at(-1)!.url).toContain('/ownership-offers/o1'));
    cleanup();
    open(`/projects/${ID}/team`, {
      project: { myPermission: 'admin' },
      members: [member(ME, 'Me', 'admin'), member('u-hana', 'Hana', 'editor')],
    });
    expect(await screen.findByText('Hana', {}, SLOW)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Offer ownership' })).toBeNull();
  });
});

// PP1.7-S11 (PRJ-11, PRJ-12, PRF-03, D-c, D-d, D-i): the invitee's side, the team on the project
// page and profile projects.
describe('[PRJ-12, D-c] the Invitations page', () => {
  const INVITE: MyInvitationDto = {
    id: 'i1',
    project: { id: ID, title: 'Soil sensors' },
    permission: 'editor',
    roleTitle: 'Hardware lead',
    status: 'pending',
    createdAt: '2026-11-01T00:00:00.000Z',
    expiresAt: '2026-12-01T00:00:00.000Z',
  };
  const OFFER: OwnershipOfferDto = {
    id: 'o1',
    project: { id: ID, title: 'Soil sensors' },
    from: person('u-owner', 'Abebe'),
    to: person(ME, 'Me'),
    createdAt: '2026-11-01T00:00:00.000Z',
    expiresAt: '2026-11-15T00:00:00.000Z',
  };

  it('accepting an invitation opens the project; declining sends a decline', async () => {
    const { sent, router } = open('/invitations', { mine: [INVITE] });
    expect(
      await screen.findByText('You’re invited to join Soil sensors as Editor.', {}, SLOW),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Decline' }));
    await waitFor(() => expect(sent.at(-1)!.url).toContain('/invitations/i1/decline'));
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/projects/${ID}`), SLOW);
  });

  it('an ownership offer: accept it (the password is asked for by the server when needed)', async () => {
    const { sent } = open('/invitations', { offers: [OFFER] });
    expect(
      await screen.findByText('Abebe offered you ownership of Soil sensors.', {}, SLOW),
    ).toBeTruthy();
    expect(screen.getByText('No invitations right now.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Accept ownership' }));
    await waitFor(() => expect(sent.at(-1)!.url).toContain('/ownership-offers/o1/accept'));
  });
});

describe('[PRJ-11, D-d] the team on the project page', () => {
  it('lists each teammate with permission and role; a blocked one has no name or link', async () => {
    open(`/projects/${ID}`, {
      members: [
        member('u-owner', 'Abebe', 'owner'),
        {
          ...member('x', 'x', 'editor', { roleTitle: 'Designer' }),
          person: null,
          shownAs: 'a_team_member',
        },
      ],
    });
    expect(await screen.findByText('A team member', {}, SLOW)).toBeTruthy();
    expect(screen.getAllByRole('link', { name: 'Abebe' }).length).toBeGreaterThan(0);
    expect(screen.getByText('Editor · Designer')).toBeTruthy();
  });
});
