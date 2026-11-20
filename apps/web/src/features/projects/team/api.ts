import type {
  EmailInvitationResultDto,
  GrantablePermission,
  JoinRequestDto,
  JoinStatusDto,
  MyInvitationDto,
  OwnershipOfferDto,
  ProfileProjectDto,
  TeamInvitationDto,
  TeamMemberDto,
} from '@ayoungvest/shared';

import { apiFetch } from '@/shared/api/client';

// Join request calls (PP1.7-S08, PRJ-10, PRJ-11, A-9). Type-only imports from the shared package.

const base = (id: string) => `/projects/${encodeURIComponent(id)}`;

export const getJoinStatus = (id: string) => apiFetch<JoinStatusDto>(`${base(id)}/my-join-status`);

export const requestToJoin = (id: string, body: { roleTitle: string; message: string }) =>
  apiFetch<{ id: string }>(`${base(id)}/join-requests`, { method: 'POST', body });

export const withdrawJoinRequest = (id: string, requestId: string) =>
  apiFetch<void>(`${base(id)}/join-requests/${encodeURIComponent(requestId)}`, {
    method: 'DELETE',
  });

export const listJoinRequests = (id: string, status: 'pending' | 'history') =>
  apiFetch<JoinRequestDto[]>(`${base(id)}/join-requests?status=${status}`);

export const answerJoinRequest = (
  id: string,
  requestId: string,
  answer: 'accept' | 'decline',
  note?: string,
) =>
  apiFetch<void>(`${base(id)}/join-requests/${encodeURIComponent(requestId)}/${answer}`, {
    method: 'POST',
    body: answer === 'decline' ? { note: note ?? '' } : {},
  });

export const setAcceptingJoinRequests = (
  id: string,
  body: { accepting: boolean; closePending: boolean },
) =>
  apiFetch<{ accepting: boolean }>(`${base(id)}/accepting-join-requests`, {
    method: 'PUT',
    body,
  });

// Members (PP1.7-S09, PRJ-11, PRJ-12, D-f).

export const listMembers = (id: string) => apiFetch<TeamMemberDto[]>(`${base(id)}/members`);

export const updateMember = (
  id: string,
  userId: string,
  patch: { permission?: GrantablePermission; roleTitle?: string; contribution?: string },
) =>
  apiFetch<void>(`${base(id)}/members/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    body: patch,
  });

/** Removing someone, or leaving when `userId` is the caller. */
export const removeMember = (id: string, userId: string) =>
  apiFetch<void>(`${base(id)}/members/${encodeURIComponent(userId)}`, { method: 'DELETE' });

// Invitations and ownership offers (PP1.7-S10, PRJ-12, D-c, D-321).

export const invite = (
  id: string,
  body: { inviteeId: string; permission: GrantablePermission; roleTitle: string },
) => apiFetch<{ id: string }>(`${base(id)}/invitations`, { method: 'POST', body });

/** PP1.9-S05: always the same answer, whether or not the address belongs to an eligible member. */
export const inviteByEmail = (
  id: string,
  body: { email: string; permission: GrantablePermission; roleTitle: string },
) =>
  apiFetch<EmailInvitationResultDto>(`${base(id)}/invitations/by-email`, { method: 'POST', body });

export const listTeamInvitations = (id: string, status: 'pending' | 'history') =>
  apiFetch<TeamInvitationDto[]>(`${base(id)}/invitations?status=${status}`);

export const revokeInvitation = (id: string, invitationId: string) =>
  apiFetch<void>(`${base(id)}/invitations/${encodeURIComponent(invitationId)}`, {
    method: 'DELETE',
  });

export const getOwnershipOffer = (id: string) =>
  apiFetch<OwnershipOfferDto | null>(`${base(id)}/ownership-offer`);

export const offerOwnership = (id: string, toUserId: string) =>
  apiFetch<{ id: string }>(`${base(id)}/ownership-offers`, { method: 'POST', body: { toUserId } });

export const cancelOwnershipOffer = (id: string, offerId: string) =>
  apiFetch<void>(`${base(id)}/ownership-offers/${encodeURIComponent(offerId)}`, {
    method: 'DELETE',
  });

// The invitee's side and profile projects (PP1.7-S11, PRF-03, D-c, D-i).

export const myInvitations = () => apiFetch<MyInvitationDto[]>('/me/invitations');

export const answerInvitation = (invitationId: string, answer: 'accept' | 'decline') =>
  apiFetch<{ projectId: string } | undefined>(
    `/invitations/${encodeURIComponent(invitationId)}/${answer}`,
    { method: 'POST', body: {} },
  );

export const myOwnershipOffers = () => apiFetch<OwnershipOfferDto[]>('/me/ownership-offers');

export const answerOwnershipOffer = (offerId: string, answer: 'accept' | 'decline') =>
  apiFetch<{ projectId: string } | undefined>(
    `/ownership-offers/${encodeURIComponent(offerId)}/${answer}`,
    { method: 'POST', body: {} },
  );

export const profileProjects = (userId: string) =>
  apiFetch<ProfileProjectDto[]>(`/profiles/${encodeURIComponent(userId)}/projects`);

export const setHiddenOnProfile = (projectId: string, hiddenOnProfile: boolean) =>
  apiFetch<void>(`/me/projects/${encodeURIComponent(projectId)}/profile-visibility`, {
    method: 'PUT',
    body: { hiddenOnProfile },
  });
