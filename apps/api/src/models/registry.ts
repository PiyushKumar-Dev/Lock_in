import type { Model } from 'mongoose';
import { User } from './User.js';
import { Category } from './Category.js';
import { Template } from './Template.js';
import { Day } from './Day.js';
import { DailyScore } from './DailyScore.js';
import { Task } from './Task.js';
import { WeekPlan } from './WeekPlan.js';
import { MonthGoal } from './MonthGoal.js';
import { BodyMeasurement, DietDay, Food, Routine, WorkoutDay } from './Health.js';
import { Metric, MetricLog } from './Metric.js';

/**
 * Every collection that holds a user's own rows (each has a `userId`).
 * Export, import "replace" and account deletion all walk this list, so a new per-user model
 * MUST be added here or it would survive a deleted account. (Sign-in tokens are deleted separately and never exported.)
 */
export const USER_DATA = {
  categories: Category,
  templates: Template,
  days: Day,
  dailyScores: DailyScore,
  tasks: Task,
  weeks: WeekPlan,
  monthGoals: MonthGoal,
  foods: Food,
  dietDays: DietDay,
  routines: Routine,
  workoutDays: WorkoutDay,
  bodyMeasurements: BodyMeasurement,
  metrics: Metric,
  metricLogs: MetricLog,
} as const;

// Untyped view for code that treats every collection the same way (deleteMany, find, insertMany).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const userDataModels = Object.entries(USER_DATA) as Array<[keyof typeof USER_DATA, Model<any>]>;

export { User };
