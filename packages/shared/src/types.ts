import type { About } from './about.js';
import type { ErrorCode, HideablePage, ProfileVisibility } from './constants.js';
import type { LockId } from './locks.js';

export interface ApiError {
  code: ErrorCode;
  message: string;
  fields?: Record<string, string>;
}

export interface Paginated<T> {
  items: T[];
  nextCursor: string | null;
}

export interface UserSettings {
  dayStart: string;
  streakAt: number;
  proteinTarget: number | null;
  kcalTarget: number | null;
  waterTarget: number | null;
  hiddenPages: HideablePage[];
  /** The lock they chose (see locks.ts). Friends see it too. */
  lock: LockId;
}

export interface PrivacySettings {
  profile: ProfileVisibility;
  showDayScore: boolean;
  showStreak: boolean;
  showWeekScore: boolean;
  showHeatmap: boolean;
  showMainGoal: boolean;
  /** What you're working on (role and focus) on your profile. */
  showAbout: boolean;
  shareDayPlan: boolean;
}

export interface MainGoal {
  title: string;
  targetDate: string | null;
  done: boolean;
  doneAt: string | null;
  company: string | null;
}

/** The signed-in user's own view of their account. */
export interface MeDto {
  id: string;
  email: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string | null;
  about: About;
  timezone: string;
  /** Two-letter ISO country code, or null when not given. Puts you on that country's leaderboard. */
  country: string | null;
  emailVerified: boolean;
  onboarded: boolean;
  settings: UserSettings;
  privacy: PrivacySettings;
  mainGoal: MainGoal | null;
  stats: { currentStreak: number; bestStreak: number };
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  user: MeDto;
}
