import type {
  MonthGoalDto,
  MonthGoalInput,
  RangeDto,
  SummaryDto,
  TaskDto,
  TaskInput,
  TaskPatch,
  WeekDto,
  WeekPut,
} from '@lockin/shared';
import { api } from './client';

export interface TaskListParams {
  scope?: string;
  status?: 'open' | 'done' | 'all';
  sort?: 'priority' | 'due';
  for?: string;
  cursor?: string;
}
export interface TaskPage {
  items: TaskDto[];
  nextCursor: string | null;
}
export interface HeatmapDto {
  year: number;
  days: Array<{ date: string; score: number | null }>;
}

const qs = (o: object) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v != null && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
};

export const trackingApi = {
  tasks: (p: TaskListParams) => api<TaskPage>(`/tasks${qs(p)}`),
  addTask: (t: TaskInput) => api<TaskDto>('/tasks', { method: 'POST', json: t }),
  patchTask: (id: string, p: TaskPatch) => api<TaskDto>(`/tasks/${id}`, { method: 'PATCH', json: p }),
  deleteTask: (id: string) => api<void>(`/tasks/${id}`, { method: 'DELETE' }),

  week: (monday: string) => api<WeekDto>(`/weeks/${monday}`),
  putWeek: (monday: string, w: WeekPut) => api<WeekDto>(`/weeks/${monday}`, { method: 'PUT', json: w }),

  monthGoals: (month: string) =>
    api<{ items: MonthGoalDto[] }>(`/month-goals${qs({ month })}`).then((r) => r.items),
  addMonthGoal: (g: MonthGoalInput) => api<MonthGoalDto>('/month-goals', { method: 'POST', json: g }),
  patchMonthGoal: (id: string, g: Partial<MonthGoalInput>) =>
    api<MonthGoalDto>(`/month-goals/${id}`, { method: 'PATCH', json: g }),
  deleteMonthGoal: (id: string) => api<void>(`/month-goals/${id}`, { method: 'DELETE' }),
  carryGoals: (from: string, to: string) =>
    api<{ items: MonthGoalDto[] }>('/month-goals/carry', { method: 'POST', json: { from, to } }),

  range: (from: string, to: string) => api<RangeDto>(`/stats/range${qs({ from, to })}`),
  heatmap: (year: number) => api<HeatmapDto>(`/stats/heatmap${qs({ year })}`),
  summary: () => api<SummaryDto>('/stats/summary'),
};

export const tk = {
  tasks: (p: TaskListParams) => ['tasks', p] as const,
  allTasks: ['tasks'] as const,
  week: (monday: string) => ['week', monday] as const,
  monthGoals: (month: string) => ['monthGoals', month] as const,
  range: (from: string, to: string) => ['range', from, to] as const,
  heatmap: (year: number) => ['heatmap', year] as const,
  summary: ['summary'] as const,
};
