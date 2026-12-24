import type {
  BlockDto,
  BlockPatch,
  CategoryDto,
  CategoryInput,
  CategoryPageDto,
  CategoryPagePut,
  CategoryPatch,
  DayDto,
  StreakDto,
  TemplateDto,
  TemplateInput,
} from '@lockin/shared';
import { api } from './client';

type Mode = 'replace' | 'append';
export type NewBlock = Partial<Omit<BlockDto, 'position'>> & { id: string };

export const planningApi = {
  day: (date: string) => api<DayDto>(`/days/${date}`),
  putDay: (date: string, body: { notes?: string; blocks: Array<Partial<BlockDto>> }) =>
    api<DayDto>(`/days/${date}`, { method: 'PUT', json: body }),
  setNotes: (date: string, notes: string) =>
    api<DayDto>(`/days/${date}`, { method: 'PATCH', json: { notes } }),
  addBlock: (date: string, block: NewBlock, index?: number) => {
    const { id, title, categoryId, plannedMin, actualMin, fixedStart, startedAt, status, notes } = block;
    return api<DayDto>(`/days/${date}/blocks`, {
      method: 'POST',
      json: { id, title, categoryId, plannedMin, actualMin, fixedStart, startedAt, status, notes, index },
    });
  },
  patchBlock: (date: string, id: string, patch: BlockPatch) =>
    api<DayDto>(`/days/${date}/blocks/${id}`, { method: 'PATCH', json: patch }),
  deleteBlock: (date: string, id: string) => api<DayDto>(`/days/${date}/blocks/${id}`, { method: 'DELETE' }),
  reorder: (date: string, ids: string[]) =>
    api<DayDto>(`/days/${date}/blocks/reorder`, { method: 'POST', json: { ids } }),
  start: (date: string, id: string) => api<DayDto>(`/days/${date}/blocks/${id}/start`, { method: 'POST' }),
  applyTemplate: (date: string, templateId: string, mode: Mode = 'replace') =>
    api<DayDto>(`/days/${date}/apply-template`, { method: 'POST', json: { templateId, mode } }),
  copyFrom: (date: string, src: string, mode: Mode = 'replace') =>
    api<DayDto>(`/days/${date}/copy-from/${src}`, { method: 'POST', json: { mode } }),

  categories: () => api<{ items: CategoryDto[] }>('/categories').then((r) => r.items),
  addCategory: (c: CategoryInput) => api<CategoryDto>('/categories', { method: 'POST', json: c }),
  patchCategory: (id: string, c: CategoryPatch) =>
    api<CategoryDto>(`/categories/${id}`, { method: 'PATCH', json: c }),
  orderCategories: (ids: string[]) => api<void>('/categories/order', { method: 'PUT', json: { ids } }),
  categoryPage: (id: string) => api<CategoryPageDto>(`/categories/${id}`),
  putCategoryPage: (id: string, p: CategoryPagePut) =>
    api<CategoryPageDto>(`/categories/${id}/page`, { method: 'PUT', json: p }),
  deleteCategory: (id: string) => api<void>(`/categories/${id}`, { method: 'DELETE' }),

  templates: () => api<{ items: TemplateDto[] }>('/templates').then((r) => r.items),
  addTemplate: (t: TemplateInput) => api<TemplateDto>('/templates', { method: 'POST', json: t }),
  patchTemplate: (id: string, t: Partial<TemplateInput>) =>
    api<TemplateDto>(`/templates/${id}`, { method: 'PATCH', json: t }),
  deleteTemplate: (id: string) => api<void>(`/templates/${id}`, { method: 'DELETE' }),
  templateFromDay: (date: string, name: string) =>
    api<TemplateDto>(`/templates/from-day/${date}`, { method: 'POST', json: { name } }),

  streak: () => api<StreakDto>('/stats/streak'),
};

export const qk = {
  day: (date: string) => ['day', date] as const,
  categories: ['categories'] as const,
  /** Kept apart from the list, which is saved for offline use; notes are not. */
  categoryPage: (id: string) => ['categoryPage', id] as const,
  templates: ['templates'] as const,
  streak: ['streak'] as const,
};

/** 24-hex id generated in the browser so optimistic rows and the server share one id. */
export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  const t = Math.floor(Date.now() / 1000);
  bytes[0] = (t >> 24) & 255;
  bytes[1] = (t >> 16) & 255;
  bytes[2] = (t >> 8) & 255;
  bytes[3] = t & 255;
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}
