import type {
  FriendDto,
  FriendRequestDto,
  GroupDetailDto,
  GroupDto,
  GroupInput,
  GroupInviteDto,
  Paginated,
  PersonDto,
  ProfileDto,
  ReportDto,
  ReportPeriod,
  SharedDayDto,
  UserCardDto,
} from '@lockin/shared';
import { api } from './client';

const items = <T>(p: Promise<{ items: T[] }>) => p.then((r) => r.items);

export const socialApi = {
  search: (q: string, cursor?: string) =>
    api<Paginated<PersonDto>>(
      `/users/search?q=${encodeURIComponent(q)}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
    ),
  profile: (username: string) => api<ProfileDto>(`/users/${encodeURIComponent(username)}`),
  report: (username: string, period: ReportPeriod) =>
    api<ReportDto>(`/users/${encodeURIComponent(username)}/report?period=${period}`),
  sharedDay: (username: string, date: string) =>
    api<SharedDayDto>(`/users/${encodeURIComponent(username)}/day/${date}`),

  friends: () => items(api<{ items: FriendDto[] }>('/friends')),
  requests: (direction: 'in' | 'out') =>
    items(api<{ items: FriendRequestDto[] }>(`/friends/requests?direction=${direction}`)),
  blocked: () => items(api<{ items: UserCardDto[] }>('/friends/blocked')),
  sendRequest: (username: string) =>
    api<{ id: string; status: 'pending' | 'accepted' }>('/friends/requests', {
      method: 'POST',
      json: { username },
    }),
  accept: (id: string) => api<{ id: string }>(`/friends/requests/${id}/accept`, { method: 'POST' }),
  decline: (id: string) => api<void>(`/friends/requests/${id}/decline`, { method: 'POST' }),
  cancel: (id: string) => api<void>(`/friends/requests/${id}`, { method: 'DELETE' }),
  unfriend: (userId: string) => api<void>(`/friends/${userId}`, { method: 'DELETE' }),
  block: (userId: string) => api<void>(`/friends/${userId}/block`, { method: 'POST' }),
  unblock: (userId: string) => api<void>(`/friends/${userId}/block`, { method: 'DELETE' }),

  groups: () => items(api<{ items: GroupDto[] }>('/groups')),
  group: (id: string) => api<GroupDetailDto>(`/groups/${id}`),
  createGroup: (g: GroupInput) => api<GroupDetailDto>('/groups', { method: 'POST', json: g }),
  patchGroup: (id: string, g: Partial<GroupInput>) =>
    api<GroupDetailDto>(`/groups/${id}`, { method: 'PATCH', json: g }),
  deleteGroup: (id: string) => api<void>(`/groups/${id}`, { method: 'DELETE' }),
  invite: (code: string) => api<GroupInviteDto>(`/groups/invite/${encodeURIComponent(code)}`),
  join: (code: string) => api<GroupDetailDto>(`/groups/join/${encodeURIComponent(code)}`, { method: 'POST' }),
  leave: (id: string) => api<void>(`/groups/${id}/leave`, { method: 'POST' }),
  rotateCode: (id: string) => api<GroupDetailDto>(`/groups/${id}/invite-code/rotate`, { method: 'POST' }),
  removeMember: (id: string, userId: string) =>
    api<GroupDetailDto>(`/groups/${id}/members/${userId}`, { method: 'DELETE' }),
  makeOwner: (id: string, userId: string) =>
    api<GroupDetailDto>(`/groups/${id}/members/${userId}/make-owner`, { method: 'POST' }),
};

export const sk = {
  friends: ['friends'] as const,
  requests: (d: 'in' | 'out') => ['friends', 'requests', d] as const,
  blocked: ['friends', 'blocked'] as const,
  search: (q: string) => ['search', q] as const,
  profile: (u: string) => ['profile', u] as const,
  report: (u: string, p: ReportPeriod) => ['profile', u, 'report', p] as const,
  sharedDay: (u: string, d: string) => ['profile', u, 'day', d] as const,
  groups: ['groups'] as const,
  group: (id: string) => ['groups', id] as const,
  invite: (code: string) => ['invite', code] as const,
};
