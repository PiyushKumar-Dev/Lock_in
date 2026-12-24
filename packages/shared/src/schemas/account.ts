import { z } from 'zod';
import { FOCUS_MAX, ROLES } from '../about.js';
import { HIDEABLE_PAGES, PROFILE_VISIBILITY } from '../constants.js';
import { countryCode } from '../countries.js';
import { LOCK_IDS } from '../locks.js';
import { displayName, password, username } from './auth.js';
import { hhmm, timezone, ymd } from './common.js';
import { categoryInput } from './planning.js';

const nullableNum = (max: number) => z.number().min(0).max(max).nullable();

export const aboutInput = z.strictObject({
  role: z.enum(ROLES).nullable(),
  focus: z
    .string()
    .trim()
    .max(FOCUS_MAX)
    .nullable()
    .transform((v) => v || null),
});

export const profilePatch = z.strictObject({
  displayName: displayName.optional(),
  username: username.optional(),
  bio: z.string().trim().max(160).nullable().optional(),
  avatarUrl: z
    .string()
    .trim()
    .max(500)
    .refine((s) => s === '' || /^https:\/\/\S+$/.test(s), 'Use an https:// link')
    .transform((s) => s || null)
    .nullable()
    .optional(),
  timezone: timezone.optional(),
  country: countryCode.nullable().optional(),
  about: aboutInput.optional(),
});
export type ProfilePatch = z.input<typeof profilePatch>;

const hiddenPages = z
  .array(z.enum(HIDEABLE_PAGES))
  .max(HIDEABLE_PAGES.length)
  .transform((v) => [...new Set(v)]);

export const settingsPatch = z.strictObject({
  dayStart: hhmm.optional(),
  streakAt: z.number().int().min(1).max(100).optional(),
  proteinTarget: nullableNum(1000).optional(),
  kcalTarget: nullableNum(20000).optional(),
  /** Litres per day. */
  waterTarget: nullableNum(20).optional(),
  hiddenPages: hiddenPages.optional(),
  /** Refused when their best streak hasn't earned it. */
  lock: z.enum(LOCK_IDS).optional(),
});
export type SettingsPatch = z.input<typeof settingsPatch>;

export const privacyPatch = z.strictObject({
  profile: z.enum(PROFILE_VISIBILITY).optional(),
  showDayScore: z.boolean().optional(),
  showStreak: z.boolean().optional(),
  showWeekScore: z.boolean().optional(),
  showHeatmap: z.boolean().optional(),
  showMainGoal: z.boolean().optional(),
  showAbout: z.boolean().optional(),
  shareDayPlan: z.boolean().optional(),
});
export type PrivacyPatch = z.input<typeof privacyPatch>;

export const mainGoalPut = z.strictObject({
  title: z.string().trim().min(1, 'Required').max(120),
  targetDate: z.preprocess((v) => (v === '' ? null : v), ymd.nullable()).default(null),
  company: z.preprocess((v) => (v === '' ? null : v), z.string().trim().max(80).nullable()).default(null),
});
export type MainGoalPut = z.input<typeof mainGoalPut>;

export const onboardingInput = z.strictObject({
  dayStart: hhmm.optional(),
  streakAt: z.number().int().min(1).max(100).optional(),
  mainGoal: mainGoalPut.nullable().optional(),
  profile: z.enum(PROFILE_VISIBILITY).optional(),
  about: aboutInput.optional(),
  /** What they chose to keep track of. Names they already have are left alone. */
  categories: z.array(categoryInput).max(20).optional(),
  hiddenPages: hiddenPages.optional(),
  /** Ignored. Copies of the website cached before day formats still send it. */
  starter: z.unknown().optional(),
});
export type OnboardingInput = z.input<typeof onboardingInput>;

export const changePasswordInput = z.strictObject({
  current: z.string().min(1, 'Required').max(128),
  next: password,
});

export const deleteAccountInput = z.strictObject({
  /** Must be exactly "DELETE <your username>". */
  confirm: z.string().max(60),
  password: z.string().max(128).optional(),
});

export const legacyImportInput = z.strictObject({
  /** The parsed JSON of a backup made with the old tracker's "Export backup". */
  data: z.record(z.string(), z.unknown()),
  mode: z.enum(['merge', 'replace']).default('merge'),
  dryRun: z.boolean().default(false),
});
export type LegacyImportInput = z.input<typeof legacyImportInput>;

export interface ImportCounts {
  categories: number;
  templates: number;
  days: number;
  tasks: number;
  weeks: number;
  monthGoals: number;
  foods: number;
  dietDays: number;
  routines: number;
  workoutDays: number;
  bodyMeasurements: number;
  metrics: number;
  metricLogs: number;
}
export interface ImportResult {
  dryRun: boolean;
  mode: 'merge' | 'replace';
  counts: ImportCounts;
  /** Things in the backup that Lock-in doesn't keep, e.g. the grocery list. */
  skipped: string[];
  settings: boolean;
  mainGoal: boolean;
}
