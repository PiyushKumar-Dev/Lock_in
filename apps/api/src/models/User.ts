import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import {
  DEFAULT_PRIVACY,
  DEFAULT_SETTINGS,
  HIDEABLE_PAGES,
  LOCK_IDS,
  FOCUS_MAX,
  PROFILE_VISIBILITY,
  ROLES,
  USERNAME_RE,
} from '@lockin/shared';

const settingsSchema = new Schema(
  {
    dayStart: { type: String, default: DEFAULT_SETTINGS.dayStart, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    streakAt: { type: Number, default: DEFAULT_SETTINGS.streakAt, min: 1, max: 100 },
    proteinTarget: { type: Number, default: null, min: 0 },
    kcalTarget: { type: Number, default: null, min: 0 },
    waterTarget: { type: Number, default: null, min: 0 },
    hiddenPages: { type: [{ type: String, enum: HIDEABLE_PAGES }], default: [] },
    lock: { type: String, enum: LOCK_IDS, default: DEFAULT_SETTINGS.lock },
  },
  { _id: false },
);

const privacySchema = new Schema(
  {
    profile: { type: String, enum: PROFILE_VISIBILITY, default: DEFAULT_PRIVACY.profile },
    showDayScore: { type: Boolean, default: DEFAULT_PRIVACY.showDayScore },
    showStreak: { type: Boolean, default: DEFAULT_PRIVACY.showStreak },
    showWeekScore: { type: Boolean, default: DEFAULT_PRIVACY.showWeekScore },
    showHeatmap: { type: Boolean, default: DEFAULT_PRIVACY.showHeatmap },
    showMainGoal: { type: Boolean, default: DEFAULT_PRIVACY.showMainGoal },
    showAbout: { type: Boolean, default: DEFAULT_PRIVACY.showAbout },
    shareDayPlan: { type: Boolean, default: DEFAULT_PRIVACY.shareDayPlan },
  },
  { _id: false },
);

/** What the person told us in setup. Both stay null for accounts made before this existed. */
const aboutSchema = new Schema(
  {
    role: { type: String, enum: [...ROLES, null], default: null },
    focus: { type: String, default: null, maxlength: FOCUS_MAX },
  },
  { _id: false },
);

const mainGoalSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    targetDate: { type: String, default: null },
    done: { type: Boolean, default: false },
    doneAt: { type: Date, default: null },
    company: { type: String, default: null, maxlength: 80 },
  },
  { _id: false },
);

const statsSchema = new Schema(
  {
    currentStreak: { type: Number, default: 0 },
    bestStreak: { type: Number, default: 0 },
    bestWeekScore: { type: Number, default: 0 },
    lastFinalised: { type: String, default: null },
    /** Friends ranked below you on this week's board at the last evening check (for "X passed you"). */
    boardBelow: { type: [String], default: undefined },
  },
  { _id: false },
);

const userSchema = new Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
    passwordHash: { type: String, select: false, default: null },
    googleId: { type: String, default: undefined },
    username: { type: String, required: true, lowercase: true, trim: true, match: USERNAME_RE },
    displayName: { type: String, required: true, trim: true, maxlength: 40 },
    avatarUrl: { type: String, default: null, maxlength: 500 },
    bio: { type: String, default: null, maxlength: 160 },
    about: { type: aboutSchema, default: () => ({}) },
    timezone: { type: String, required: true },
    /** ISO country code the person chose, for the country leaderboard. Never guessed. */
    country: { type: String, default: null, match: /^[A-Z]{2}$/ },
    emailVerified: { type: Boolean, default: false },
    failedLogins: { type: Number, default: 0, select: false },
    lockedUntil: { type: Date, default: null, select: false },
    /** Access tokens issued before this are refused (set on password change/reset). */
    tokensValidAfter: { type: Date, default: null, select: false },
    onboardedAt: { type: Date, default: null },
    settings: { type: settingsSchema, default: () => ({}) },
    privacy: { type: privacySchema, default: () => ({}) },
    mainGoal: { type: mainGoalSchema, default: null },
    stats: { type: statsSchema, default: () => ({}) },
  },
  { timestamps: true },
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ username: 1 }, { unique: true });
userSchema.index({ googleId: 1 }, { unique: true, sparse: true });
userSchema.index({ 'privacy.profile': 1, emailVerified: 1 }); // global boards + search eligibility
userSchema.index({ country: 1, 'privacy.profile': 1 }); // country boards
userSchema.index({ timezone: 1 }); // hourly cron fan-out by local time

export type UserAttrs = InferSchemaType<typeof userSchema>;
export type UserDoc = HydratedDocument<UserAttrs>;
export const User = model('User', userSchema);
