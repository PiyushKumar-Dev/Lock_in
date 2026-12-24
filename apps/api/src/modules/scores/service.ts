import { Types } from 'mongoose';
import { computeStreak, dayTotals, nowIn, type DayScoreDto, type ScoreTask } from '@lockin/shared';
import { Day } from '../../models/Day.js';
import { DailyScore } from '../../models/DailyScore.js';
import { User } from '../../models/User.js';

/**
 * Tasks that score on a date. Filled in by the tasks module (step 3); until then days score on blocks only.
 * Kept as a hook so this module doesn't import tasks directly.
 */
export type TaskLoader = (userId: string, date: string) => Promise<ScoreTask[]>;
let loadTasks: TaskLoader = async () => [];
/** Every date some task scores on (so rescoreAll can find days that only have tasks). */
let loadTaskDates: (userId: string) => Promise<string[]> = async () => [];
export const setTaskLoader = (fn: TaskLoader, dates?: (userId: string) => Promise<string[]>) => {
  loadTasks = fn;
  if (dates) loadTaskDates = dates;
};

/** Recomputes the day's score from the database (never from client numbers) and stores it. */
export async function recomputeDay(
  userId: string,
  date: string,
  opts: { store?: boolean; skipStreak?: boolean } = {},
): Promise<DayScoreDto> {
  const store = opts.store ?? true;
  const [day, tasks, user] = await Promise.all([
    Day.findOne({ userId, date }).lean(),
    loadTasks(userId, date),
    User.findById(userId, { settings: 1, timezone: 1 }).lean(),
  ]);
  const blocks = [...(day?.blocks ?? [])]
    .sort((a, b) => a.position - b.position)
    .map((b) => ({ ...b, plannedMin: b.plannedMin ?? null }));
  const t = dayTotals(blocks, tasks, user?.settings?.dayStart ?? undefined);
  const dto: DayScoreDto = {
    score: t.score,
    credit: t.credit,
    missed: t.missed,
    done: t.done,
    total: t.total,
    plannedMin: t.plannedMin,
    qualifies: t.qualifies,
  };
  if (!store) return dto;
  if (t.total === 0) {
    await DailyScore.deleteOne({ userId, date });
  } else {
    await DailyScore.updateOne({ userId, date }, { $set: dto }, { upsert: true });
  }
  if (user && !opts.skipStreak) await refreshStreak(userId, user.timezone, user.settings?.streakAt ?? 60);
  return dto;
}

/**
 * Recomputes current/best streak from DailyScore and caches it on the user.
 * The cached best only counts finished days (before today): a day that touches the line in the morning and
 * then drops when tasks are added must not leave a permanent "best streak". Today still shows in the
 * returned best, because the live run can be the best one.
 */
export async function refreshStreak(userId: string, timezone: string, streakAt: number) {
  const rows = await DailyScore.find(
    { userId: new Types.ObjectId(userId) },
    { date: 1, score: 1, _id: 0 },
  ).lean();
  const today = nowIn(timezone).date;
  const all = new Map(rows.map((r) => [r.date, r.score ?? null]));
  const s = computeStreak(all, today, streakAt);
  const settled = computeStreak(new Map([...all].filter(([d]) => d < today)), today, streakAt);
  const saved = await User.findOneAndUpdate(
    { _id: userId },
    { $set: { 'stats.currentStreak': s.current }, $max: { 'stats.bestStreak': settled.best } },
    { returnDocument: 'after', projection: { stats: 1 } },
  ).lean();
  const best = Math.max(s.best, saved?.stats?.bestStreak ?? 0);
  return { current: s.current, best, freeDayOn: s.freeDayOn, today, scores: rows };
}

/**
 * Re-scores every date that has a plan or a stored score (after the day start changes, or an import).
 * Runs one date at a time so a big history doesn't flood the database.
 */
export async function rescoreAll(userId: string) {
  const [days, scores] = await Promise.all([
    Day.distinct('date', { userId }),
    DailyScore.distinct('date', { userId: new Types.ObjectId(userId) }),
  ]);
  const extra = await loadTaskDates(userId);
  const dates = [...new Set([...days, ...scores, ...extra])].sort();
  for (const d of dates) await recomputeDay(userId, d, { store: true, skipStreak: true });
  const user = await User.findById(userId, { settings: 1, timezone: 1 }).lean();
  if (user) await refreshStreak(userId, user.timezone, user.settings?.streakAt ?? 60);
  return dates.length;
}
