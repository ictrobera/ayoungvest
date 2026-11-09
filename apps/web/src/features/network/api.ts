import type {
  BlockedMemberDto,
  FollowerDto,
  ConnectionRequestResult,
  ConnectionStatusDto,
  ConnectionRequestDto,
  MemberSummaryDto,
  MutualConnectionsDto,
  NetworkCountsDto,
} from '@ayoungvest/shared';

import { apiFetch } from '@/shared/api/client';

export type Paged<T> = { data: T[]; nextCursor: string | null };

// Network calls (PP1.5-S05; the API is PP1.5-S01–S04). Type-only imports from shared (D-200).

export const getConnectionStatus = (userId: string) =>
  apiFetch<ConnectionStatusDto>(`/me/connection-status/${encodeURIComponent(userId)}`);

export const sendRequest = (addresseeId: string, note: string) =>
  apiFetch<ConnectionRequestResult>('/connections/requests', {
    method: 'POST',
    body: { addresseeId, note },
  });

const request = (id: string) => `/connections/requests/${encodeURIComponent(id)}`;
export const acceptRequest = (id: string) =>
  apiFetch<void>(`${request(id)}/accept`, { method: 'POST' });
export const declineRequest = (id: string) =>
  apiFetch<void>(`${request(id)}/decline`, { method: 'POST' });
export const withdrawRequest = (id: string) => apiFetch<void>(request(id), { method: 'DELETE' });

export const removeConnection = (userId: string) =>
  apiFetch<void>(`/connections/${encodeURIComponent(userId)}`, { method: 'DELETE' });

const follows = (userId: string) => `/follows/user/${encodeURIComponent(userId)}`;
export const follow = (userId: string) => apiFetch<void>(follows(userId), { method: 'PUT' });
export const unfollow = (userId: string) => apiFetch<void>(follows(userId), { method: 'DELETE' });

// Counts, mutual connections and blocking (PP1.5-S06).
export const getNetworkCounts = (userId: string) =>
  apiFetch<NetworkCountsDto>(`/users/${encodeURIComponent(userId)}/network-counts`);
export const getMutualConnections = (userId: string) =>
  apiFetch<MutualConnectionsDto>(`/users/${encodeURIComponent(userId)}/mutual-connections`);
export const blockMember = (userId: string) =>
  apiFetch<void>(`/blocks/${encodeURIComponent(userId)}`, { method: 'PUT' });

// The Network page (PP1.5-S07).
const pageQuery = (cursor: string | undefined, extra: Record<string, string> = {}) => {
  const params = new URLSearchParams(extra);
  if (cursor) params.set('cursor', cursor);
  const query = params.toString();
  return query ? `?${query}` : '';
};
export const listConnections = (userId: string, cursor?: string) =>
  apiFetch<Paged<MemberSummaryDto>>(
    `/users/${encodeURIComponent(userId)}/connections${pageQuery(cursor)}`,
  );
export const listRequests = (direction: 'incoming' | 'outgoing', cursor?: string) =>
  apiFetch<Paged<ConnectionRequestDto>>(`/connections/requests${pageQuery(cursor, { direction })}`);

// Following, followers and blocked members (PP1.5-S08).
export const listFollowing = (cursor?: string) =>
  apiFetch<Paged<MemberSummaryDto>>(`/me/following${pageQuery(cursor)}`);
export const listFollowers = (cursor?: string) =>
  apiFetch<Paged<FollowerDto>>(`/me/followers${pageQuery(cursor)}`);
export const removeFollower = (userId: string) =>
  apiFetch<void>(`/me/followers/${encodeURIComponent(userId)}`, { method: 'DELETE' });
export const listBlocked = (cursor?: string) =>
  apiFetch<Paged<BlockedMemberDto>>(`/me/blocks${pageQuery(cursor)}`);
export const unblockMember = (userId: string) =>
  apiFetch<void>(`/blocks/${encodeURIComponent(userId)}`, { method: 'DELETE' });
