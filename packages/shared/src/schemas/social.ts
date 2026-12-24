import { z } from 'zod';
import { USERNAME_RE, type ProfileVisibility } from '../constants.js';
import type { About } from '../about.js';
import type { LockId } from '../locks.js';
import { REPORT_PERIODS, type ReportSummary } from '../report.js';
import type { BlockStatus } from '../scoring.js';
import type { MainGoal } from '../types.js';
import { objectId, ymd } from './common.js';

// ---------- limits
export const MAX_FRIENDS = 500;
export const MAX_PENDING_OUT = 50;
export const MAX_GROUP_MEMBERS = 50;
export const MAX_GROUPS_PER_USER = 20;
/** Invite codes: 6 characters without look-alikes (no 0/O, 1/I/L). */
export const INVITE_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const INVITE_CODE_RE = /^[A-HJKMNP-Z2-9]{6}$/;

// ---------- inputs
export const usernameParams = z.strictObject({
  username: z.string().trim().toLowerCase().regex(USERNAME_RE, 'Not a valid username'),
});
export const userDayParams = usernameParams.extend({ date: ymd });
export const reportQuery = z.strictObject({ period: z.enum(REPORT_PERIODS).default('week') });
export const userIdParams = z.strictObject({ userId: objectId });
export const searchQuery = z.strictObject({
  q: z.string().trim().min(1, 'Type at least 1 character').max(40),
  cursor: z.string().max(40).optional(),
});
export const friendRequestInput = z.strictObject({
  username: z.string().trim().toLowerCase().min(1, 'Required').max(20),
});
export const requestsQuery = z.strictObject({ direction: z.enum(['in', 'out']).default('in') });

export const groupInput = z.strictObject({
  name: z.string().trim().min(1, 'Required').max(40),
  description: z.string().trim().max(200).default(''),
});
export const groupPatch = groupInput.partial();
export type GroupInput = z.input<typeof groupInput>;
export const inviteParams = z.strictObject({
  code: z.string().trim().toUpperCase().regex(INVITE_CODE_RE, 'Invite codes are 6 letters and digits'),
});
export const groupMemberParams = z.strictObject({ id: objectId, userId: objectId });

// ---------- responses
/** How the person looking relates to the person shown. */
export type Relation = 'self' | 'friends' | 'request_sent' | 'request_received' | 'none' | 'blocked';

/** The smallest safe view of a person: enough for lists and search. */
export interface UserCardDto {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  /** The lock they chose (see locks.ts). */
  lock: LockId;
}

/** A search result: the person plus how you're connected, so the list shows the right button. */
export interface PersonDto extends UserCardDto {
  relation: Relation;
  requestId: string | null;
}

export interface ProfileStatsDto {
  /** Each field is present only if that person's privacy settings allow it. */
  today?: { date: string; score: number | null };
  streak?: { current: number; best: number };
  week?: { monday: string; score: number | null };
  mainGoal?: MainGoal | null;
  /** What they're working on (role and focus). */
  about?: About;
  heatmap?: Array<{ date: string; score: number | null }>;
  /** The score that locks a day for them. Sent with the heatmap, to tell which of its days are locked. */
  streakAt?: number;
  sharesDayPlan?: boolean;
}

export interface ProfileDto extends UserCardDto {
  bio: string | null;
  /** Two-letter country code, if they gave one and you may see their progress. */
  country: string | null;
  visibility: ProfileVisibility;
  relation: Relation;
  /** Id of the pending friend request between you, if any (to accept, decline or cancel it). */
  requestId: string | null;
  /** false = you see only the name and picture ("friends only" profile and you aren't friends yet). */
  canSeeStats: boolean;
  stats: ProfileStatsDto;
  friendCount: number;
  groupsInCommon: Array<{ id: string; name: string }>;
  joinedAt: string;
}

/** Someone's week or month so far. Only sent when they share their daily history with you. */
export interface ReportDto {
  period: (typeof REPORT_PERIODS)[number];
  from: string;
  to: string;
  /** Every day of the period so far; null = no score that day. */
  days: Array<{ date: string; score: number | null }>;
  summary: ReportSummary;
  /** The whole week or month before, or null if they hadn't joined yet. */
  previous: ReportSummary | null;
}

export interface FriendDto {
  user: UserCardDto;
  since: string;
  /** Today's score in their time zone, if they share it. */
  today: number | null | undefined;
  /** Current streak, if they share it. */
  streak: number | undefined;
}

export interface FriendRequestDto {
  id: string;
  user: UserCardDto;
  direction: 'in' | 'out';
  createdAt: string;
}

export interface SharedDayDto {
  date: string;
  score: number | null;
  blocks: Array<{
    title: string;
    plannedMin: number;
    fixedStart: string | null;
    status: BlockStatus;
    category: { name: string; color: string } | null;
  }>;
}

export type GroupRole = 'owner' | 'member';

export interface GroupDto {
  id: string;
  name: string;
  description: string;
  role: GroupRole;
  memberCount: number;
  inviteCode: string;
  createdAt: string;
}

export interface GroupMemberDto {
  user: UserCardDto;
  role: GroupRole;
  joinedAt: string;
}

export interface GroupDetailDto extends GroupDto {
  members: GroupMemberDto[];
}

/** What you see from an invite link before joining. */
export interface GroupInviteDto {
  id: string;
  name: string;
  description: string;
  memberCount: number;
  full: boolean;
  alreadyMember: boolean;
}

/** A random invite code from the safe alphabet. `rand` returns 0 ≤ x < 1 (crypto-backed on the server). */
export function makeInviteCode(rand: () => number = Math.random): string {
  let s = '';
  for (let i = 0; i < 6; i++) s += INVITE_CODE_ALPHABET[Math.floor(rand() * INVITE_CODE_ALPHABET.length)];
  return s;
}
