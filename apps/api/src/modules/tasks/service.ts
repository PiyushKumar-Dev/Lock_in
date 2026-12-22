import { Types } from 'mongoose';
import { taskScoreDate, type TaskDto, type TaskPatch } from '@lockin/shared';
import { Task, type TaskAttrs } from '../../models/Task.js';
import { notFound } from '../../lib/errors.js';
import { userClock } from '../../lib/userTime.js';
import { recomputeDay, setTaskLoader } from '../scores/service.js';

type TaskDoc = TaskAttrs & { _id: Types.ObjectId; createdAt?: Date };

export const toTaskDto = (t: TaskDoc): TaskDto => ({
  id: String(t._id),
  title: t.title,
  scope: t.scope as TaskDto['scope'],
  priority: t.priority as 1 | 2 | 3,
  due: t.due ?? null,
  done: t.done,
  doneAt: t.doneAt ?? null,
  missed: t.missed,
  missedOn: t.missedOn ?? null,
  budget: t.budget ?? null,
  notes: t.notes ?? '',
  createdAt: (t.createdAt ?? new Date()).toISOString(),
});

/** Tasks that score on `date`: due that day, or marked missed that day. */
export async function tasksScoringOn(userId: string, date: string) {
  const rows = await Task.find({ userId, $or: [{ due: date }, { missedOn: date }] }).lean();
  return rows.filter((t) => taskScoreDate(t) === date);
}

// Register with the scores module so day scores include tasks.
setTaskLoader(tasksScoringOn, async (userId) => {
  const [due, missed] = await Promise.all([
    Task.distinct('due', { userId, due: { $ne: null } }),
    Task.distinct('missedOn', { userId, missedOn: { $ne: null } }),
  ]);
  return [...due, ...missed].filter((d): d is string => typeof d === 'string');
});

const scoreDates = (t: Pick<TaskAttrs, 'due' | 'done' | 'missed' | 'missedOn'>) => taskScoreDate(t);

async function rescore(userId: string, ...dates: Array<string | null | undefined>) {
  for (const d of new Set(dates.filter((x): x is string => Boolean(x)))) await recomputeDay(userId, d);
}

export async function createTask(
  userId: string,
  input: Omit<TaskDto, 'id' | 'done' | 'doneAt' | 'missed' | 'missedOn' | 'createdAt'>,
) {
  const t = await Task.create({ ...input, userId });
  await rescore(userId, t.due);
  return toTaskDto(t.toObject() as TaskDoc);
}

export async function updateTask(userId: string, id: string, patch: TaskPatch) {
  const before = await Task.findOne({ _id: id, userId }).lean();
  if (!before) throw notFound('Task not found');
  const { today } = await userClock(userId);
  const { done, missed, ...rest } = patch;
  const set: Record<string, unknown> = { ...rest };
  if (done === true) Object.assign(set, { done: true, doneAt: today, missed: false, missedOn: null });
  if (done === false) Object.assign(set, { done: false, doneAt: null });
  if (missed === true && done !== true)
    Object.assign(set, { missed: true, missedOn: today, done: false, doneAt: null });
  if (missed === false) Object.assign(set, { missed: false, missedOn: null });
  const after = await Task.findOneAndUpdate(
    { _id: id, userId },
    { $set: set },
    { returnDocument: 'after', runValidators: true },
  ).lean();
  if (!after) throw notFound('Task not found');
  await rescore(userId, scoreDates(before), scoreDates(after));
  return toTaskDto(after as TaskDoc);
}

export async function deleteTask(userId: string, id: string) {
  const t = await Task.findOneAndDelete({ _id: id, userId }).lean();
  if (!t) throw notFound('Task not found');
  await rescore(userId, scoreDates(t));
}

export async function getTask(userId: string, id: string) {
  const t = await Task.findOne({ _id: id, userId }).lean();
  if (!t) throw notFound('Task not found');
  return toTaskDto(t as TaskDoc);
}

export async function listTasks(
  userId: string,
  q: { scope: string; status: string; sort: string; for?: string; limit: number; cursor?: string },
) {
  if (q.for) {
    // The Today panel: tasks scoring on that day, plus (if it is today) anything overdue or undated for the day.
    const { today } = await userClock(userId);
    const or: object[] = [{ due: q.for }, { missedOn: q.for }];
    if (q.for === today) {
      or.push({ done: false, missed: false, due: { $lt: today, $ne: null } });
      or.push({ done: false, missed: false, scope: 'day', due: null });
    }
    const rows = await Task.find({ userId, $or: or })
      .sort({ done: 1, missed: 1, priority: 1, createdAt: 1 })
      .limit(200)
      .lean();
    const items = rows
      .filter((t) => taskScoreDate(t) === q.for || (q.for === today && !t.done && !t.missed))
      .map((t) => toTaskDto(t as TaskDoc));
    return { items, nextCursor: null };
  }
  const filter: Record<string, unknown> = { userId };
  if (q.scope !== 'all') filter.scope = q.scope;
  if (q.status === 'open') filter.done = false;
  if (q.status === 'done') filter.done = true;
  const offset = q.cursor
    ? Math.max(0, Number.parseInt(Buffer.from(q.cursor, 'base64url').toString(), 10) || 0)
    : 0;
  const sort: Record<string, 1 | -1> =
    q.sort === 'due'
      ? { done: 1, dueSort: 1, priority: 1, _id: 1 }
      : { done: 1, priority: 1, dueSort: 1, _id: 1 };
  const rows = await Task.aggregate([
    { $match: { ...filter, userId: new Types.ObjectId(userId) } },
    { $addFields: { dueSort: { $ifNull: ['$due', '9999-12-31'] } } },
    { $sort: sort },
    { $skip: offset },
    { $limit: q.limit + 1 },
  ]);
  const more = rows.length > q.limit;
  return {
    items: rows.slice(0, q.limit).map((t) => toTaskDto(t as TaskDoc)),
    nextCursor: more ? Buffer.from(String(offset + q.limit)).toString('base64url') : null,
  };
}
