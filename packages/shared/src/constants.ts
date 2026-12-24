import { DEFAULT_LOCK, type LockId } from './locks.js';

export const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;
export const DISPLAY_NAME_MAX = 40;
export const BIO_MAX = 160;

export const MAX_FAILED_LOGINS = 5;
export const LOCK_MINUTES = 15;
export const RESET_TOKEN_MINUTES = 30;
export const VERIFY_TOKEN_HOURS = 48;
export const MAX_CODE_TRIES = 5; // wrong guesses allowed per emailed code

export const PROFILE_VISIBILITY = ['public', 'friends', 'private'] as const;
export type ProfileVisibility = (typeof PROFILE_VISIBILITY)[number];

/** Pages a person can take out of their menu. Today and Settings always stay. */
export const HIDEABLE_PAGES = [
  'progress',
  'week',
  'month',
  'tasks',
  'health',
  'friends',
  'groups',
  'leaderboard',
] as const;
export type HideablePage = (typeof HIDEABLE_PAGES)[number];

export const DEFAULT_SETTINGS = {
  dayStart: '06:00',
  streakAt: 60,
  proteinTarget: null as number | null,
  kcalTarget: null as number | null,
  waterTarget: null as number | null,
  hiddenPages: [] as HideablePage[],
  lock: DEFAULT_LOCK as LockId,
};

export const DEFAULT_PRIVACY = {
  profile: 'friends' as ProfileVisibility,
  showDayScore: true,
  showStreak: true,
  showWeekScore: true,
  showHeatmap: true,
  showMainGoal: true,
  showAbout: true,
  shareDayPlan: false,
};

/** Machine-readable error codes. Every API error is `{ code, message, fields? }`. */
export const ERROR_CODES = [
  'VALIDATION_ERROR',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'RATE_LIMITED',
  'ACCOUNT_LOCKED',
  'INVALID_CREDENTIALS',
  'INVALID_TOKEN',
  'EMAIL_NOT_VERIFIED',
  'PAYLOAD_TOO_LARGE',
  'INTERNAL',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];
