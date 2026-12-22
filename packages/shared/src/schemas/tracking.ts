import { z } from 'zod';
import { objectId, ymd } from './common.js';

export const TASK_SCOPES = ['day', 'week', 'month', 'personal'] as const;
export type TaskScope = (typeof TASK_SCOPES)[number];
export const PRIORITIES = [1, 2, 3] as const;

const nullableDate = z.preprocess((v) => (v === '' ? null : v), ymd.nullable());

export const taskInput = z.strictObject({
  title: z.string().trim().min(1, 'Required').max(200),
  scope: z.enum(TASK_SCOPES).default('day'),
  priority: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(2),
  due: nullableDate.default(null),
  budget: z.number().min(0).max(1e9).nullable().default(null),
  notes: z.string().max(1000).default(''),
});
export type TaskInput = z.input<typeof taskInput>;

/** done / missed are flags; the server stamps doneAt and missedOn itself (in your time zone). */
export const taskPatch = z.strictObject({
  title: z.string().trim().min(1).max(200).optional(),
  scope: z.enum(TASK_SCOPES).optional(),
  priority: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  due: nullableDate.optional(),
  budget: z.number().min(0).max(1e9).nullable().optional(),
  notes: z.string().max(1000).optional(),
  done: z.boolean().optional(),
  missed: z.boolean().optional(),
});
export type TaskPatch = z.input<typeof taskPatch>;

export const taskQuery = z.strictObject({
  scope: z.enum([...TASK_SCOPES, 'all']).default('all'),
  status: z.enum(['open', 'done', 'all']).default('open'),
  sort: z.enum(['priority', 'due']).default('priority'),
  /** Tasks that belong on this day's Today panel (score on it, plus overdue/undated if it is today). */
  for: ymd.optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
  cursor: z.string().max(40).optional(),
});

export interface TaskDto {
  id: string;
  title: string;
  scope: TaskScope;
  priority: 1 | 2 | 3;
  due: string | null;
  done: boolean;
  doneAt: string | null;
  missed: boolean;
  missedOn: string | null;
  budget: number | null;
  notes: string;
  createdAt: string;
}

// ---------- week plans ----------

const checkItem = z.strictObject({
  id: objectId.optional(),
  title: z.string().trim().max(200),
  done: z.boolean().default(false),
});
export const weekPut = z.strictObject({
  goals: z.array(checkItem).max(30),
  days: z.array(z.array(checkItem).max(30)).length(7),
});
export type WeekPut = z.input<typeof weekPut>;
export const mondayParams = z.strictObject({ monday: ymd });

export interface CheckItemDto {
  id: string;
  title: string;
  done: boolean;
}
export interface WeekDto {
  monday: string;
  goals: CheckItemDto[];
  days: CheckItemDto[][];
}

// ---------- month goals ----------

export const MONTH_GOAL_STATUSES = ['not_started', 'in_progress', 'done', 'dropped'] as const;
export type MonthGoalStatus = (typeof MONTH_GOAL_STATUSES)[number];
export const ym = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM');

export const monthGoalInput = z.strictObject({
  month: ym,
  title: z.string().trim().min(1, 'Required').max(200),
  categoryId: objectId.nullable().default(null),
  target: z.string().trim().max(200).default(''),
  deadline: nullableDate.default(null),
  status: z.enum(MONTH_GOAL_STATUSES).default('not_started'),
  progress: z.number().int().min(0).max(100).default(0),
});
export const monthGoalPatch = monthGoalInput.omit({ month: true }).partial().extend({ month: ym.optional() });
export type MonthGoalInput = z.input<typeof monthGoalInput>;
export const monthQuery = z.strictObject({ month: ym });
export const carryInput = z.strictObject({ from: ym, to: ym });

export interface MonthGoalDto {
  id: string;
  month: string;
  title: string;
  categoryId: string | null;
  target: string;
  deadline: string | null;
  status: MonthGoalStatus;
  progress: number;
}

// ---------- stats ----------

export const rangeQuery = z.strictObject({ from: ymd, to: ymd });
export const yearQuery = z.strictObject({ year: z.coerce.number().int().min(2000).max(2100) });

export interface DayStatDto {
  date: string;
  score: number | null;
  done: number;
  total: number;
  missed: number;
  plannedMin: number;
  qualifies: boolean;
  /** Open tasks due that day. */
  tasksDue: number;
}

export interface PeriodDto {
  score: number;
  done: number;
  total: number;
  missed: number;
}

export interface RangeDto {
  from: string;
  to: string;
  days: DayStatDto[];
  period: PeriodDto;
}

export interface SummaryDto {
  today: string;
  streakAt: number;
  day: { today: number | null; yesterday: number | null; done: number; total: number; missed: number };
  week: PeriodDto & { previous: PeriodDto };
  month: PeriodDto & { previous: PeriodDto };
  streak: { current: number; best: number };
}

export function addMonths(ymStr: string, n: number): string {
  const [y, m] = ymStr.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}
