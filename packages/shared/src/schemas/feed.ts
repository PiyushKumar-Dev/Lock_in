import { z } from 'zod';
import { PERIODS } from '../leaderboard.js';
import { objectId } from './common.js';
import type { UserCardDto } from './social.js';

// ---------- leaderboards
export const LEADERBOARD_SCOPES = ['friends', 'group', 'country', 'global'] as const;
export type LeaderboardScope = (typeof LEADERBOARD_SCOPES)[number];
export const leaderboardQuery = z
  .strictObject({
    scope: z.enum(LEADERBOARD_SCOPES).default('friends'),
    groupId: objectId.optional(),
    period: z.enum(PERIODS).default('week'),
    cursor: z
      .string()
      .regex(/^\d{1,5}$/)
      .optional(),
  })
  .refine((q) => q.scope !== 'group' || Boolean(q.groupId), { message: 'Pick a group', path: ['groupId'] });
export type LeaderboardQuery = z.input<typeof leaderboardQuery>;

export interface LeaderboardRowDto {
  /** null = "Not ranked yet" (fewer than 3 qualifying days in the period). */
  rank: number | null;
  user: UserCardDto;
  cs: number | null;
  activeDays: number;
  /** Current streak, if they share it. */
  streak: number | undefined;
  /** CS change vs the previous period (null for "all time" or no data before). */
  delta: number | null;
  /** Last 7 days' scores, oldest first, if they share day scores. */
  spark: Array<number | null> | undefined;
  me: boolean;
}

export interface LeaderboardDto {
  scope: LeaderboardScope;
  period: (typeof PERIODS)[number];
  groupId: string | null;
  /** The country this board is for (scope "country"): always your own. */
  country: string | null;
  rows: LeaderboardRowDto[];
  /** Your own row (so it can be pinned at the bottom when you're off-screen), or null if you're not on it. */
  me: LeaderboardRowDto | null;
  /** Why you aren't on this board, if you aren't. */
  notListed: 'unverified' | 'no_country' | 'not_public' | null;
  total: number;
  nextCursor: string | null;
  updatedAt: string;
}

// ---------- feed & reactions
export const EVENT_TYPES = ['perfect_day', 'streak', 'best_week', 'group_join', 'goal_achieved'] as const;
export type EventType = (typeof EVENT_TYPES)[number];
export const REACTIONS = ['👏', '🔥', '💪'] as const;
export type ReactionEmoji = (typeof REACTIONS)[number];

export const feedQuery = z
  .strictObject({
    scope: z.enum(['friends', 'group']).default('friends'),
    groupId: objectId.optional(),
    cursor: z.string().max(60).optional(),
  })
  .refine((q) => q.scope !== 'group' || Boolean(q.groupId), { message: 'Pick a group', path: ['groupId'] });
export const reactInput = z.strictObject({ emoji: z.enum(REACTIONS) });

export interface FeedEventDto {
  id: string;
  user: UserCardDto;
  type: EventType;
  /** perfect_day {date} · streak {days} · best_week {monday, score} · group_join {groupId, groupName} · goal_achieved {title, company} */
  payload: Record<string, string | number | null>;
  createdAt: string;
  reactions: Record<ReactionEmoji, number>;
  myReaction: ReactionEmoji | null;
  mine: boolean;
}

// ---------- notifications
export const NOTIFICATION_TYPES = [
  'friend_request',
  'friend_accepted',
  'group_join',
  'reaction',
  'passed_you',
  'streak_risk',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
export const notificationsQuery = z.strictObject({ cursor: z.string().max(60).optional() });
export const markReadInput = z
  .strictObject({ ids: z.array(objectId).max(100).optional(), all: z.boolean().optional() })
  .refine((v) => v.all || (v.ids?.length ?? 0) > 0, 'Give ids or all: true');

export interface NotificationDto {
  id: string;
  type: NotificationType;
  /** The person who caused it (requester, reactor, the friend who passed you…), if any. */
  actor: UserCardDto | null;
  /** group_join {groupId, groupName} · reaction {eventId, emoji, eventType} · passed_you {period} · streak_risk {streak, streakAt, score, freeDayOn: null when a free day is to spare} */
  payload: Record<string, string | number | null>;
  read: boolean;
  createdAt: string;
}
