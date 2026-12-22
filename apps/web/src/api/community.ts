import type {
  FeedEventDto,
  LeaderboardDto,
  LeaderboardScope,
  NotificationDto,
  Paginated,
  Period,
  ReactionEmoji,
} from '@lockin/shared';
import { api } from './client';

const qs = (o: Record<string, string | undefined>) =>
  new URLSearchParams(Object.entries(o).filter((e): e is [string, string] => e[1] !== undefined)).toString();

export interface BoardArgs {
  scope: LeaderboardScope;
  period: Period;
  groupId?: string;
}
export interface FeedArgs {
  scope: 'friends' | 'group';
  groupId?: string;
}

/** Leaderboards, the activity feed, reactions and the notification bell (step 6). */
export const communityApi = {
  board: (a: BoardArgs, cursor?: string) =>
    api<LeaderboardDto>(
      `/leaderboards?${qs({ scope: a.scope, period: a.period, groupId: a.groupId, cursor })}`,
    ),
  feed: (a: FeedArgs, cursor?: string) =>
    api<Paginated<FeedEventDto>>(`/feed?${qs({ scope: a.scope, groupId: a.groupId, cursor })}`),
  react: (eventId: string, emoji: ReactionEmoji) =>
    api<void>(`/events/${eventId}/react`, { method: 'POST', json: { emoji } }),
  unreact: (eventId: string) => api<void>(`/events/${eventId}/react`, { method: 'DELETE' }),
  notifications: (cursor?: string) =>
    api<Paginated<NotificationDto>>(`/notifications${cursor ? `?${qs({ cursor })}` : ''}`),
  unreadCount: () => api<{ count: number }>('/notifications/unread-count'),
  markRead: (body: { ids: string[] } | { all: true }) =>
    api<void>('/notifications/read', { method: 'POST', json: body }),
};

export const ck = {
  board: (a: BoardArgs) => ['leaderboard', a.scope, a.groupId ?? '', a.period] as const,
  feed: (a: FeedArgs) => ['feed', a.scope, a.groupId ?? ''] as const,
  notifications: ['notifications'] as const,
  unread: ['notifications', 'unread'] as const,
};
