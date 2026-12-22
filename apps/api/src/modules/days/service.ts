import { Types } from 'mongoose';
import {
  nowIn,
  starterByKey,
  STARTER_CATEGORY_COLORS,
  MAX_BLOCKS_PER_DAY,
  type BlockDto,
  type BlockPatch,
  type DayDto,
} from '@lockin/shared';
import { Day } from '../../models/Day.js';
import { Template } from '../../models/Template.js';
import { User } from '../../models/User.js';
import { AppError, badRequest, notFound } from '../../lib/errors.js';
import { recomputeDay } from '../scores/service.js';
import { assertOwnCategories, ensureCategories } from '../categories/service.js';

type BlockLike = {
  _id: Types.ObjectId;
  title?: string | null;
  categoryId?: Types.ObjectId | null;
  plannedMin?: number | null;
  actualMin?: number | null;
  fixedStart?: string | null;
  startedAt?: string | null;
  status: BlockDto['status'];
  notes?: string | null;
  position: number;
};

export const toBlockDto = (b: BlockLike): BlockDto => ({
  id: String(b._id),
  title: b.title ?? '',
  categoryId: b.categoryId ? String(b.categoryId) : null,
  plannedMin: b.plannedMin ?? null,
  actualMin: b.actualMin ?? null,
  fixedStart: b.fixedStart ?? null,
  startedAt: b.startedAt ?? null,
  status: b.status,
  notes: b.notes ?? '',
  position: b.position,
});

/** Blocks as stored, normalised for writing: fresh positions 0..n-1. */
type NewBlock = Omit<BlockDto, 'id' | 'position'> & { id?: string };

const toStored = (blocks: NewBlock[]) =>
  blocks.map((b, i) => ({
    _id: b.id ? new Types.ObjectId(b.id) : new Types.ObjectId(),
    title: b.title,
    categoryId: b.categoryId ? new Types.ObjectId(b.categoryId) : null,
    plannedMin: b.plannedMin,
    actualMin: b.actualMin,
    fixedStart: b.fixedStart,
    startedAt: b.startedAt,
    status: b.status,
    notes: b.notes,
    position: i,
  }));

function assertUniqueIds(blocks: NewBlock[]) {
  const ids = blocks.map((b) => b.id).filter(Boolean);
  if (new Set(ids).size !== ids.length) throw badRequest('Duplicate block ids');
}
function assertCapacity(n: number) {
  if (n > MAX_BLOCKS_PER_DAY) throw badRequest(`A day can have at most ${MAX_BLOCKS_PER_DAY} blocks`);
}

export async function getDay(userId: string, date: string, store = false): Promise<DayDto> {
  const [day, score] = await Promise.all([
    Day.findOne({ userId, date }).lean(),
    recomputeDay(userId, date, { store }),
  ]);
  const blocks = [...(day?.blocks ?? [])]
    .sort((a, b) => a.position - b.position)
    .map((b) => toBlockDto(b as BlockLike));
  return { date, notes: day?.notes ?? '', blocks, score };
}

/** Saves, then returns the fresh day with its server-computed score. */
async function writeBlocks(userId: string, date: string, blocks: NewBlock[], notes?: string) {
  assertCapacity(blocks.length);
  assertUniqueIds(blocks);
  await assertOwnCategories(
    userId,
    blocks.map((b) => b.categoryId),
  );
  await Day.updateOne(
    { userId, date },
    { $set: { blocks: toStored(blocks), ...(notes !== undefined && { notes }) } },
    { upsert: true, runValidators: true },
  );
  return getDay(userId, date, true);
}

const current = async (userId: string, date: string): Promise<BlockDto[]> =>
  (await getDay(userId, date)).blocks;

export const putDay = (userId: string, date: string, body: { notes: string; blocks: NewBlock[] }) =>
  writeBlocks(userId, date, body.blocks, body.notes);

export async function setNotes(userId: string, date: string, notes: string) {
  await Day.updateOne({ userId, date }, { $set: { notes } }, { upsert: true });
  return getDay(userId, date);
}

export async function addBlock(userId: string, date: string, block: NewBlock, index?: number) {
  const blocks = await current(userId, date);
  if (block.id && blocks.some((b) => b.id === block.id))
    throw new AppError(409, 'CONFLICT', 'Block already exists');
  const at = index == null ? blocks.length : Math.max(0, Math.min(index, blocks.length));
  blocks.splice(at, 0, block as BlockDto);
  return writeBlocks(userId, date, blocks);
}

export async function patchBlock(userId: string, date: string, id: string, patch: BlockPatch) {
  if (patch.categoryId) await assertOwnCategories(userId, [patch.categoryId]);
  const set = Object.fromEntries(Object.entries(patch).map(([k, v]) => [`blocks.$.${k}`, v]));
  const r = await Day.updateOne(
    { userId, date, 'blocks._id': new Types.ObjectId(id) },
    { $set: set },
    { runValidators: true },
  );
  if (!r.matchedCount) throw notFound('Block not found');
  return getDay(userId, date, true);
}

export async function deleteBlock(userId: string, date: string, id: string) {
  const blocks = await current(userId, date);
  const next = blocks.filter((b) => b.id !== id);
  if (next.length === blocks.length) throw notFound('Block not found');
  return writeBlocks(userId, date, next);
}

export async function reorder(userId: string, date: string, ids: string[]) {
  const blocks = await current(userId, date);
  const byId = new Map(blocks.map((b) => [b.id, b]));
  if (ids.length !== blocks.length || new Set(ids).size !== ids.length || !ids.every((i) => byId.has(i))) {
    throw badRequest('ids must list every block of the day exactly once');
  }
  return writeBlocks(
    userId,
    date,
    ids.map((i) => byId.get(i)!),
  );
}

/** Records the start time as the server's "now" in the user's time zone. */
export async function startBlock(userId: string, date: string, id: string) {
  const user = await User.findById(userId, { timezone: 1 }).lean();
  if (!user) throw notFound('User not found');
  return patchBlock(userId, date, id, { startedAt: nowIn(user.timezone).time });
}

const fresh = (
  b: Pick<BlockDto, 'title' | 'categoryId' | 'plannedMin' | 'fixedStart' | 'notes'>,
): NewBlock => ({
  title: b.title,
  categoryId: b.categoryId,
  plannedMin: b.plannedMin,
  fixedStart: b.fixedStart,
  notes: b.notes,
  actualMin: null,
  startedAt: null,
  status: 'pending',
});

export async function applyTemplate(
  userId: string,
  date: string,
  opts: { templateId?: string; starter?: string; mode: 'replace' | 'append' },
) {
  let incoming: NewBlock[];
  if (opts.starter) {
    const st = starterByKey(opts.starter);
    if (!st) throw notFound('Starter template not found');
    const names = [...new Set(st.blocks.map((b) => b.category))];
    const ids = await ensureCategories(
      userId,
      names.map((n) => ({ name: n, color: STARTER_CATEGORY_COLORS[n] ?? '#64748b' })),
    );
    incoming = st.blocks.map((b) =>
      fresh({
        title: b.title,
        categoryId: ids.get(b.category.toLowerCase()) ?? null,
        plannedMin: b.plannedMin,
        fixedStart: b.fixedStart ?? null,
        notes: '',
      }),
    );
  } else {
    const t = await Template.findOne({ _id: opts.templateId, userId }).lean();
    if (!t) throw notFound('Template not found');
    incoming = t.blocks.map((b) =>
      fresh({
        title: b.title ?? '',
        categoryId: b.categoryId ? String(b.categoryId) : null,
        plannedMin: b.plannedMin ?? null,
        fixedStart: b.fixedStart ?? null,
        notes: b.notes ?? '',
      }),
    );
  }
  const base = opts.mode === 'append' ? await current(userId, date) : [];
  return writeBlocks(userId, date, [...base, ...incoming]);
}

/** Copies another day's plan (titles, categories, planned minutes, fixed starts) with progress reset. */
export async function copyFrom(userId: string, date: string, src: string, mode: 'replace' | 'append') {
  if (src === date) throw badRequest('Pick a different day to copy from');
  const source = await current(userId, src);
  if (!source.length) throw badRequest(`${src} has no blocks to copy`);
  const base = mode === 'append' ? await current(userId, date) : [];
  return writeBlocks(userId, date, [...base, ...source.map(fresh)]);
}
