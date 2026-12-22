import type {
  BodyDto,
  BodyPut,
  DietDayDto,
  DietStatDto,
  FoodDto,
  FoodInput,
  MetricDto,
  MetricInput,
  MetricLogDto,
  RoutineDto,
  RoutineInput,
  WorkoutDayDto,
  WorkoutStatDto,
} from '@lockin/shared';
import { api } from './client';

const items = <T>(p: Promise<{ items: T[] }>) => p.then((r) => r.items);
const range = (from: string, to: string) => `?from=${from}&to=${to}`;

export const healthApi = {
  foods: () => items(api<{ items: FoodDto[] }>('/foods')),
  addFood: (f: FoodInput) => api<FoodDto>('/foods', { method: 'POST', json: f }),
  patchFood: (id: string, f: Partial<FoodInput>) =>
    api<FoodDto>(`/foods/${id}`, { method: 'PATCH', json: f }),
  deleteFood: (id: string) => api<void>(`/foods/${id}`, { method: 'DELETE' }),

  diet: (date: string) => api<DietDayDto>(`/diet/${date}`),
  putDiet: (d: DietDayDto) =>
    api<DietDayDto>(`/diet/${d.date}`, {
      method: 'PUT',
      json: {
        water: d.water,
        entries: d.entries.map(({ id, meal, name, protein, kcal }) => ({ id, meal, name, protein, kcal })),
      },
    }),
  dietRange: (from: string, to: string) => items(api<{ items: DietStatDto[] }>(`/diet${range(from, to)}`)),

  routines: () => items(api<{ items: RoutineDto[] }>('/routines')),
  addRoutine: (r: RoutineInput) => api<RoutineDto>('/routines', { method: 'POST', json: r }),
  patchRoutine: (id: string, r: Partial<RoutineInput>) =>
    api<RoutineDto>(`/routines/${id}`, { method: 'PATCH', json: r }),
  deleteRoutine: (id: string) => api<void>(`/routines/${id}`, { method: 'DELETE' }),

  workout: (date: string) => api<WorkoutDayDto>(`/workouts/${date}`),
  putWorkout: (w: WorkoutDayDto) =>
    api<WorkoutDayDto>(`/workouts/${w.date}`, { method: 'PUT', json: { entries: w.entries } }),
  workoutRange: (from: string, to: string) =>
    items(api<{ items: WorkoutStatDto[] }>(`/workouts${range(from, to)}`)),

  body: (from: string, to: string) => items(api<{ items: BodyDto[] }>(`/body${range(from, to)}`)),
  putBody: (date: string, b: BodyPut) => api<BodyDto>(`/body/${date}`, { method: 'PUT', json: b }),
  deleteBody: (date: string) => api<void>(`/body/${date}`, { method: 'DELETE' }),

  metrics: () => items(api<{ items: MetricDto[] }>('/metrics')),
  addMetric: (m: MetricInput) => api<MetricDto>('/metrics', { method: 'POST', json: m }),
  patchMetric: (id: string, m: Partial<MetricInput> & { position?: number }) =>
    api<MetricDto>(`/metrics/${id}`, { method: 'PATCH', json: m }),
  deleteMetric: (id: string) => api<void>(`/metrics/${id}`, { method: 'DELETE' }),
  metricLogs: (from: string, to: string) =>
    items(api<{ items: MetricLogDto[] }>(`/metric-logs${range(from, to)}`)),
  putMetricLog: (date: string, values: Record<string, number | null>) =>
    api<MetricLogDto>(`/metric-logs/${date}`, { method: 'PUT', json: { values } }),
};

export const hk = {
  foods: ['foods'] as const,
  diet: (date: string) => ['diet', date] as const,
  dietRange: (from: string, to: string) => ['diet', 'range', from, to] as const,
  routines: ['routines'] as const,
  workout: (date: string) => ['workout', date] as const,
  workoutRange: (from: string, to: string) => ['workout', 'range', from, to] as const,
  body: ['body'] as const,
  metrics: ['metrics'] as const,
  metricLogs: (from: string, to: string) => ['metricLogs', from, to] as const,
};
