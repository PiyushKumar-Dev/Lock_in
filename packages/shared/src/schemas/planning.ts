import { z } from 'zod';
import { BLOCK_STATUSES } from '../scoring.js';
import { hhmm, objectId, ymd } from './common.js';

const minutes = z.number().int().min(0).max(1440);
/** Empty string from an input clears the value. */
const optionalTime = z.preprocess((v) => (v === '' ? null : v), hhmm.nullable());

export const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a #RRGGBB colour');

export const categoryInput = z.strictObject({
  name: z.string().trim().min(1, 'Required').max(30),
  color: hexColor,
});
export const categoryPatch = categoryInput
  .partial()
  .extend({ position: z.number().int().min(0).max(1000).optional() });
export type CategoryInput = z.infer<typeof categoryInput>;

export const blockInput = z.strictObject({
  /** Optional client-generated id (24 hex chars) so optimistic UI and server agree. */
  id: objectId.optional(),
  title: z.string().trim().max(120).default(''),
  categoryId: objectId.nullable().default(null),
  plannedMin: minutes.nullable().default(null),
  actualMin: minutes.nullable().default(null),
  fixedStart: optionalTime.default(null),
  startedAt: optionalTime.default(null),
  status: z.enum(BLOCK_STATUSES).default('pending'),
  notes: z.string().max(1000).default(''),
});
export type BlockInput = z.input<typeof blockInput>;

export const blockPatch = z.strictObject({
  title: z.string().trim().max(120).optional(),
  categoryId: objectId.nullable().optional(),
  plannedMin: minutes.nullable().optional(),
  actualMin: minutes.nullable().optional(),
  fixedStart: optionalTime.optional(),
  startedAt: optionalTime.optional(),
  status: z.enum(BLOCK_STATUSES).optional(),
  notes: z.string().max(1000).optional(),
});
export type BlockPatch = z.input<typeof blockPatch>;

export const MAX_BLOCKS_PER_DAY = 60;

export const dayPut = z.strictObject({
  notes: z.string().max(5000).default(''),
  blocks: z.array(blockInput).max(MAX_BLOCKS_PER_DAY),
});
export type DayPut = z.input<typeof dayPut>;

export const dayNotesPatch = z.strictObject({ notes: z.string().max(5000) });

export const reorderInput = z.strictObject({ ids: z.array(objectId).max(MAX_BLOCKS_PER_DAY) });

export const templateBlockInput = z.strictObject({
  title: z.string().trim().max(120).default(''),
  categoryId: objectId.nullable().default(null),
  plannedMin: minutes.nullable().default(null),
  fixedStart: optionalTime.default(null),
  notes: z.string().max(1000).default(''),
});
export const templateInput = z.strictObject({
  name: z.string().trim().min(1, 'Required').max(60),
  blocks: z.array(templateBlockInput).max(MAX_BLOCKS_PER_DAY),
});
export const templatePatch = templateInput.partial();
export type TemplateInput = z.input<typeof templateInput>;

export const templateFromDay = z.strictObject({ name: z.string().trim().min(1, 'Required').max(60) });

export const applyTemplateInput = z
  .strictObject({
    templateId: objectId.optional(),
    starter: z.string().max(40).optional(),
    mode: z.enum(['replace', 'append']).default('replace'),
  })
  .refine((v) => Boolean(v.templateId) !== Boolean(v.starter), 'Give either templateId or starter');

export const copyFromInput = z.strictObject({ mode: z.enum(['replace', 'append']).default('replace') });

export const dateParams = z.strictObject({ date: ymd });
export const dateBlockParams = z.strictObject({ date: ymd, id: objectId });
export const copyParams = z.strictObject({ date: ymd, src: ymd });
export const idParams = z.strictObject({ id: objectId });

// ---------- DTOs ----------

export interface CategoryDto {
  id: string;
  name: string;
  color: string;
  position: number;
}

export interface BlockDto {
  id: string;
  title: string;
  categoryId: string | null;
  plannedMin: number | null;
  actualMin: number | null;
  fixedStart: string | null;
  startedAt: string | null;
  status: (typeof BLOCK_STATUSES)[number];
  notes: string;
  position: number;
}

export interface DayScoreDto {
  score: number | null;
  credit: number;
  missed: number;
  done: number;
  total: number;
  plannedMin: number;
  qualifies: boolean;
}

export interface DayDto {
  date: string;
  notes: string;
  blocks: BlockDto[];
  score: DayScoreDto;
}

export interface TemplateBlockDto {
  title: string;
  categoryId: string | null;
  plannedMin: number | null;
  fixedStart: string | null;
  notes: string;
}

export interface TemplateDto {
  id: string;
  name: string;
  blocks: TemplateBlockDto[];
}

export interface StreakDto {
  current: number;
  best: number;
  streakAt: number;
  today: { date: string; score: number | null; onLine: boolean };
}
