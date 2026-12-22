import { z } from 'zod';
import { objectId, ymd } from './common.js';

/** Health data is private: never shared with friends, groups or feeds. */

export const MEALS = ['Breakfast', 'Lunch', 'Snack', 'Dinner', 'Other'] as const;
export type Meal = (typeof MEALS)[number];

const amount = (max: number) => z.number().min(0).max(max).nullable().default(null);

// ---------- foods (your quick-add list) ----------

export const foodInput = z.strictObject({
  name: z.string().trim().min(1, 'Required').max(60),
  protein: z.number().min(0).max(500).default(0),
  kcal: z.number().min(0).max(10000).default(0),
});
export const foodPatch = foodInput.partial();
export type FoodInput = z.input<typeof foodInput>;
export interface FoodDto {
  id: string;
  name: string;
  protein: number;
  kcal: number;
}

// ---------- diet days ----------

export const dietEntryInput = z.strictObject({
  id: objectId.optional(),
  meal: z.enum(MEALS).default('Other'),
  name: z.string().trim().max(100).default(''),
  protein: amount(500),
  kcal: amount(10000),
});
export const dietPut = z.strictObject({
  /** Litres of water. */
  water: z.number().min(0).max(20).nullable().default(null),
  entries: z.array(dietEntryInput).max(100),
});
export type DietPut = z.input<typeof dietPut>;

export interface DietEntryDto {
  id: string;
  meal: Meal;
  name: string;
  protein: number | null;
  kcal: number | null;
}
export interface DietDayDto {
  date: string;
  water: number | null;
  entries: DietEntryDto[];
  protein: number;
  kcal: number;
}

// ---------- routines and workouts ----------

const exerciseItem = z.strictObject({
  id: objectId.optional(),
  name: z.string().trim().max(80).default(''),
  /** Free text such as "3 × 12" or "5 km". */
  detail: z.string().trim().max(80).default(''),
});
export const routineInput = z.strictObject({
  name: z.string().trim().min(1, 'Required').max(60),
  items: z.array(exerciseItem).max(40).default([]),
});
export const routinePatch = routineInput.partial();
export type RoutineInput = z.input<typeof routineInput>;
export interface ExerciseItemDto {
  id: string;
  name: string;
  detail: string;
}
export interface RoutineDto {
  id: string;
  name: string;
  items: ExerciseItemDto[];
}

export const workoutEntryInput = exerciseItem.extend({
  minutes: z.number().int().min(0).max(1440).nullable().default(null),
  done: z.boolean().default(false),
});
export const workoutPut = z.strictObject({ entries: z.array(workoutEntryInput).max(60) });
export type WorkoutPut = z.input<typeof workoutPut>;
export interface WorkoutEntryDto extends ExerciseItemDto {
  minutes: number | null;
  done: boolean;
}
export interface WorkoutDayDto {
  date: string;
  entries: WorkoutEntryDto[];
}

// ---------- body measurements ----------

export const bodyPut = z.strictObject({
  waist: z.number().min(0).max(400).nullable().default(null),
  weight: z.number().min(0).max(700).nullable().default(null),
});
export type BodyPut = z.input<typeof bodyPut>;
export interface BodyDto {
  date: string;
  waist: number | null;
  weight: number | null;
}

// ---------- range summaries ----------

export const healthRangeQuery = z.strictObject({ from: ymd, to: ymd });
export interface DietStatDto {
  date: string;
  protein: number;
  kcal: number;
  water: number | null;
}
export interface WorkoutStatDto {
  date: string;
  done: number;
  total: number;
  /** Minutes of exercises marked done. */
  minutes: number;
}

// ---------- daily numbers (metrics) ----------

export const metricInput = z.strictObject({
  name: z.string().trim().min(1, 'Required').max(40),
  unit: z.string().trim().max(12).default(''),
  target: z.number().min(0).max(1e6).nullable().default(null),
  better: z.enum(['higher', 'lower']).default('higher'),
});
export const metricPatch = metricInput
  .partial()
  .extend({ position: z.number().int().min(0).max(1000).optional() });
export type MetricInput = z.input<typeof metricInput>;
export interface MetricDto {
  id: string;
  name: string;
  unit: string;
  target: number | null;
  better: 'higher' | 'lower';
  position: number;
}
export const metricLogPut = z.strictObject({
  /** metric id → value; null clears it. */
  values: z.record(objectId, z.number().min(-1e9).max(1e9).nullable()),
});
export interface MetricLogDto {
  date: string;
  values: Record<string, number>;
}

/** Did a value meet its metric's target? null when there's no value or no target. */
export function metricMet(
  m: Pick<MetricDto, 'target' | 'better'>,
  v: number | null | undefined,
): boolean | null {
  if (v == null || m.target == null) return null;
  return m.better === 'lower' ? v <= m.target : v >= m.target;
}

export const sumBy = <T>(xs: readonly T[], f: (x: T) => number | null | undefined) =>
  Math.round(xs.reduce((a, x) => a + (f(x) ?? 0), 0) * 10) / 10;
