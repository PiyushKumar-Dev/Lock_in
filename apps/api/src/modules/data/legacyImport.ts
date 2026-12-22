/**
 * Imports a backup JSON made with the old single-file tracker ("Export backup").
 *
 * The backup is untrusted input, so every value is checked and clamped here rather than trusted:
 * bad rows are skipped, never fatal. Two modes:
 *  - merge (default): adds what's missing and keeps everything you already have when they clash
 *    (same date, same name, same task title + due date)
 *  - replace: deletes your planning and health data first, then imports
 * A dry run builds the same plan and only returns the counts.
 */
import { Types } from 'mongoose';
import {
  BLOCK_STATUSES,
  MAX_BLOCKS_PER_DAY,
  MEALS,
  hhmm,
  mondayOf,
  ymd,
  type ImportCounts,
  type ImportResult,
} from '@lockin/shared';
import { badRequest } from '../../lib/errors.js';
import { User } from '../../models/User.js';
import { userDataModels } from '../../models/registry.js';
import { Category } from '../../models/Category.js';
import { Template } from '../../models/Template.js';
import { Day } from '../../models/Day.js';
import { Task } from '../../models/Task.js';
import { WeekPlan } from '../../models/WeekPlan.js';
import { MonthGoal } from '../../models/MonthGoal.js';
import { BodyMeasurement, DietDay, Food, Routine, WorkoutDay } from '../../models/Health.js';
import { Metric, MetricLog } from '../../models/Metric.js';
import { rescoreAll } from '../scores/service.js';

type Obj = Record<string, unknown>;
const LIMIT = 5000; // rows per collection; a 10-year daily history fits

// ---------- defensive readers ----------
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v.slice(0, LIMIT) : []);
const entries = (v: unknown): Array<[string, unknown]> => (isObj(v) ? Object.entries(v).slice(0, LIMIT) : []);
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const num = (v: unknown, min: number, max: number): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null;
};
const date = (v: unknown): string | null => (ymd.safeParse(v).success ? (v as string) : null);
const time = (v: unknown): string | null => (hhmm.safeParse(v).success ? (v as string) : null);
const color = (v: unknown) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : '#64748b');
const key = (s: string) => s.toLowerCase();

const GOAL_STATUS: Record<string, string> = {
  'not started': 'not_started',
  'in progress': 'in_progress',
  done: 'done',
  dropped: 'dropped',
};

export function looksLikeLegacyBackup(o: Obj) {
  return 'days' in o && 'tasks' in o;
}

interface Plan {
  counts: ImportCounts;
  skipped: string[];
  docs: Record<string, Obj[]>;
  settings: Obj | null;
  mainGoal: Obj | null;
}

async function buildPlan(userId: string, data: Obj, mode: 'merge' | 'replace'): Promise<Plan> {
  const uidObj = new Types.ObjectId(userId);
  const merge = mode === 'merge';
  const docs: Record<string, Obj[]> = {};
  const push = (k: string, d: Obj) => (docs[k] ??= []).push({ ...d, userId: uidObj });

  // What already exists (merge mode only).
  const have = async <T>(q: Promise<T[]>) => (merge ? q : Promise.resolve([] as T[]));
  const [cats, tpls, days, tasks, weeks, foods, diets, routines, workouts, body, metrics, mlogs, goals] =
    await Promise.all([
      have(Category.find({ userId }, { name: 1 }).lean()),
      have(Template.find({ userId }, { name: 1 }).lean()),
      have(Day.find({ userId, 'blocks.0': { $exists: true } }, { date: 1 }).lean()),
      have(Task.find({ userId }, { title: 1, due: 1 }).lean()),
      have(WeekPlan.find({ userId }, { monday: 1 }).lean()),
      have(Food.find({ userId }, { name: 1 }).lean()),
      have(DietDay.find({ userId }, { date: 1 }).lean()),
      have(Routine.find({ userId }, { name: 1 }).lean()),
      have(WorkoutDay.find({ userId }, { date: 1 }).lean()),
      have(BodyMeasurement.find({ userId }, { date: 1 }).lean()),
      have(Metric.find({ userId }, { name: 1 }).lean()),
      have(MetricLog.find({ userId }, { date: 1 }).lean()),
      have(MonthGoal.find({ userId }, { month: 1, title: 1 }).lean()),
    ]);
  const metricCount = merge ? metrics.length : 0;

  // Categories: reuse yours with the same name, otherwise create. Legacy id → our id.
  const catByName = new Map(cats.map((c) => [key(c.name), c._id]));
  const catId = new Map<string, Types.ObjectId>();
  for (const c of arr(data.categories).filter(isObj)) {
    const name = str(c.name, 30);
    if (!name) continue;
    let id = catByName.get(key(name));
    if (!id) {
      id = new Types.ObjectId();
      catByName.set(key(name), id);
      push('categories', {
        _id: id,
        name,
        color: color(c.color),
        position: (docs.categories?.length ?? 0) + cats.length,
      });
    }
    if (typeof c.id === 'string') catId.set(c.id, id as Types.ObjectId);
  }
  const cat = (v: unknown) => (typeof v === 'string' ? (catId.get(v) ?? null) : null);

  const block = (b: Obj, i: number) => ({
    title: str(b.title, 120),
    categoryId: cat(b.cat),
    plannedMin: num(b.planned, 0, 1440),
    actualMin: num(b.actual, 0, 1440),
    fixedStart: time(b.fixed),
    startedAt: time(b.started),
    status: (BLOCK_STATUSES as readonly string[]).includes(b.status as string)
      ? (b.status as string)
      : b.done === true
        ? 'done'
        : 'pending',
    notes: str(b.notes, 1000),
    position: i,
  });

  // Templates
  const tplNames = new Set(tpls.map((t) => key(t.name)));
  for (const t of arr(data.templates).filter(isObj)) {
    const name = str(t.name, 60);
    if (!name || tplNames.has(key(name))) continue;
    tplNames.add(key(name));
    push('templates', {
      name,
      blocks: arr(t.blocks)
        .filter(isObj)
        .slice(0, MAX_BLOCKS_PER_DAY)
        .map((b, i) => {
          const { title, categoryId, plannedMin, fixedStart, notes } = block(b, i);
          return { title, categoryId, plannedMin, fixedStart, notes };
        }),
    });
  }

  // Days
  const dayDates = new Set(days.map((d) => d.date));
  for (const [d, v] of entries(data.days)) {
    if (!date(d) || !isObj(v) || dayDates.has(d)) continue;
    const blocks = arr(v.blocks).filter(isObj).slice(0, MAX_BLOCKS_PER_DAY).map(block);
    const notes = str(v.notes, 5000);
    if (!blocks.length && !notes) continue;
    push('days', { date: d, notes, blocks });
  }

  // Tasks, plus the old "Extra corner" as personal tasks with a budget
  const taskKeys = new Set(tasks.map((t) => `${key(t.title)}|${t.due ?? ''}`));
  const addTask = (t: Obj) => {
    const k = `${key(t.title as string)}|${(t.due as string | null) ?? ''}`;
    if (!t.title || taskKeys.has(k)) return;
    taskKeys.add(k);
    push('tasks', t);
  };
  for (const t of arr(data.tasks).filter(isObj)) {
    const done = t.done === true;
    const missed = !done && t.missed === true;
    addTask({
      title: str(t.title, 200),
      scope: ['day', 'week', 'month'].includes(t.scope as string) ? t.scope : 'day',
      priority: [1, 2, 3].includes(Number(t.pri)) ? Number(t.pri) : 2,
      due: date(t.due),
      done,
      doneAt: done ? date(t.doneAt) : null,
      missed,
      missedOn: missed ? date(t.missedOn) : null,
      budget: null,
      notes: str(t.notes, 1000),
    });
  }
  for (const x of arr(data.extra).filter(isObj)) {
    addTask({
      title: str(x.item, 200),
      scope: 'personal',
      priority: 2,
      due: date(x.due),
      done: x.done === true,
      doneAt: null,
      missed: false,
      missedOn: null,
      budget: num(x.budget, 0, 1e9),
      notes: str(x.notes, 1000),
    });
  }

  // Week plans
  const mondays = new Set(weeks.map((w) => w.monday));
  const check = (i: unknown) =>
    isObj(i) ? { title: str(i.text ?? i.title, 200), done: i.done === true } : null;
  for (const [m, w] of entries(data.weeks)) {
    if (!date(m) || mondayOf(m) !== m || !isObj(w) || mondays.has(m)) continue;
    const goalsIn = arr(w.goals)
      .map(check)
      .filter((x) => x && x.title)
      .slice(0, 30);
    const items = arr(w.days)
      .slice(0, 7)
      .flatMap((list, day) =>
        arr(list)
          .map(check)
          .filter((x) => x && x.title)
          .slice(0, 30)
          .map((x) => ({ ...x, day })),
      );
    if (!goalsIn.length && !items.length) continue;
    push('weeks', { monday: m, goals: goalsIn, items });
  }

  // Month goals
  const goalKeys = new Set(goals.map((g) => `${g.month}|${key(g.title)}`));
  for (const g of arr(data.goals).filter(isObj)) {
    const month = typeof g.month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(g.month) ? g.month : null;
    const title = str(g.title, 200);
    if (!month || !title || goalKeys.has(`${month}|${key(title)}`)) continue;
    goalKeys.add(`${month}|${key(title)}`);
    push('monthGoals', {
      month,
      title,
      categoryId: cat(g.cat),
      target: str(g.target, 200),
      deadline: date(g.deadline),
      status: GOAL_STATUS[key(str(g.status, 20))] ?? 'not_started',
      progress: Math.round(num(g.progress, 0, 100) ?? 0),
    });
  }

  // Foods
  const foodNames = new Set(foods.map((f) => key(f.name)));
  for (const f of arr(data.foods).filter(isObj).slice(0, 200)) {
    const name = str(f.name, 60);
    if (!name || foodNames.has(key(name))) continue;
    foodNames.add(key(name));
    push('foods', { name, protein: num(f.protein, 0, 500) ?? 0, kcal: num(f.kcal, 0, 10000) ?? 0 });
  }

  // Diet days
  const dietDates = new Set(diets.map((d) => d.date));
  for (const [d, v] of entries(data.diet)) {
    if (!date(d) || !isObj(v) || dietDates.has(d)) continue;
    const list = arr(v.entries)
      .filter(isObj)
      .slice(0, 100)
      .map((e) => ({
        meal: (MEALS as readonly string[]).includes(e.meal as string) ? e.meal : 'Other',
        name: str(e.food ?? e.name, 100),
        protein: num(e.protein, 0, 500),
        kcal: num(e.kcal, 0, 10000),
      }));
    const water = num(v.water, 0, 20);
    if (!list.length && water == null) continue;
    push('dietDays', { date: d, water, entries: list });
  }

  // Routines
  const routineNames = new Set(routines.map((r) => key(r.name)));
  for (const r of arr(data.routines).filter(isObj).slice(0, 50)) {
    const name = str(r.name, 60) || 'Routine';
    if (routineNames.has(key(name))) continue;
    routineNames.add(key(name));
    push('routines', {
      name,
      items: arr(r.items)
        .filter(isObj)
        .slice(0, 40)
        .map((i) => ({ name: str(i.name, 80), detail: str(i.detail, 80) })),
    });
  }

  // Workout days
  const workoutDates = new Set(workouts.map((w) => w.date));
  for (const [d, v] of entries(data.exercise)) {
    if (!date(d) || !isObj(v) || workoutDates.has(d)) continue;
    const list = arr(v.entries)
      .filter(isObj)
      .slice(0, 60)
      .map((e) => ({
        name: str(e.name, 80),
        detail: str(e.detail, 80),
        minutes: num(e.minutes, 0, 1440),
        done: e.done === true,
      }));
    if (list.length) push('workoutDays', { date: d, entries: list });
  }

  // Body measurements (one per date; the last one in the file wins)
  const bodyDates = new Set(body.map((b) => b.date));
  const bodyRows = new Map<string, Obj>();
  for (const b of arr(data.body).filter(isObj)) {
    const d = date(b.date);
    const waist = num(b.waist, 0, 400);
    const weight = num(b.weight, 0, 700);
    if (!d || bodyDates.has(d) || (waist == null && weight == null)) continue;
    bodyRows.set(d, { date: d, waist, weight });
  }
  for (const b of bodyRows.values()) push('bodyMeasurements', b);

  // Daily numbers and their values
  const metricNames = new Map(metrics.map((m) => [key(m.name), m._id as Types.ObjectId]));
  const metricId = new Map<string, Types.ObjectId>();
  for (const m of arr(data.metrics).filter(isObj).slice(0, 20)) {
    const name = str(m.name, 40);
    if (!name) continue;
    let id = metricNames.get(key(name));
    if (!id) {
      id = new Types.ObjectId();
      metricNames.set(key(name), id);
      push('metrics', {
        _id: id,
        name,
        unit: str(m.unit, 12),
        target: num(m.target, 0, 1e6),
        better: m.better === 'lower' ? 'lower' : 'higher',
        position: metricCount + (docs.metrics?.length ?? 0),
      });
    }
    if (typeof m.id === 'string') metricId.set(m.id, id);
  }
  const logDates = new Set(mlogs.map((l) => l.date));
  for (const [d, v] of entries(data.mlog)) {
    if (!date(d) || !isObj(v) || logDates.has(d)) continue;
    const values: Record<string, number> = {};
    for (const [legacyId, val] of Object.entries(v)) {
      const id = metricId.get(legacyId);
      const n = num(val, -1e9, 1e9);
      if (id && n != null) values[String(id)] = n;
    }
    if (Object.keys(values).length) push('metricLogs', { date: d, values });
  }

  // Settings and main goal (the old "job" goal)
  const s = isObj(data.settings) ? data.settings : {};
  const settings: Obj = {};
  if (time(s.dayStart)) settings['settings.dayStart'] = s.dayStart;
  const streakAt = num(s.streakAt, 1, 100);
  if (streakAt != null) settings['settings.streakAt'] = Math.round(streakAt);
  const protein = num(s.protein, 0, 1000);
  if (protein != null) settings['settings.proteinTarget'] = protein;
  const kcal = num(s.kcal, 0, 20000);
  if (kcal != null) settings['settings.kcalTarget'] = kcal;
  const water = num(s.water, 0, 20);
  if (water != null) settings['settings.waterTarget'] = water;

  const job = isObj(data.job) ? data.job : null;
  const mainGoal =
    job && str(job.title, 120)
      ? {
          title: str(job.title, 120),
          targetDate: date(job.target),
          company: str(job.company, 80) || null,
          done: job.done === true,
          doneAt:
            job.done === true && date(job.doneAt) ? new Date(`${job.doneAt as string}T12:00:00Z`) : null,
        }
      : null;

  const skipped: string[] = [];
  const grocery = arr(data.grocery).length;
  if (grocery) skipped.push(`${grocery} grocery item${grocery > 1 ? 's' : ''} (Lock-in has no grocery list)`);

  const n = (k: string) => docs[k]?.length ?? 0;
  return {
    docs,
    skipped,
    settings: Object.keys(settings).length ? settings : null,
    mainGoal,
    counts: {
      categories: n('categories'),
      templates: n('templates'),
      days: n('days'),
      tasks: n('tasks'),
      weeks: n('weeks'),
      monthGoals: n('monthGoals'),
      foods: n('foods'),
      dietDays: n('dietDays'),
      routines: n('routines'),
      workoutDays: n('workoutDays'),
      bodyMeasurements: n('bodyMeasurements'),
      metrics: n('metrics'),
      metricLogs: n('metricLogs'),
    },
  };
}

export async function importLegacy(
  userId: string,
  data: Obj,
  opts: { mode: 'merge' | 'replace'; dryRun: boolean },
): Promise<ImportResult> {
  if (!looksLikeLegacyBackup(data))
    throw badRequest('That file is not a tracker backup. Choose the .json file made with "Export backup".');
  const plan = await buildPlan(userId, data, opts.mode);
  const user = await User.findById(userId, { mainGoal: 1 }).lean();
  // Merge keeps your own settings and goal; replace takes the backup's.
  const applySettings = Boolean(plan.settings) && opts.mode === 'replace';
  const applyGoal = Boolean(plan.mainGoal) && (opts.mode === 'replace' || !user?.mainGoal);

  if (!opts.dryRun) {
    if (opts.mode === 'replace') await Promise.all(userDataModels.map(([, M]) => M.deleteMany({ userId })));
    for (const [name, M] of userDataModels) {
      const rows = plan.docs[name];
      if (rows?.length) await M.insertMany(rows, { ordered: false });
    }
    const set: Obj = { ...(applySettings ? plan.settings : {}) };
    if (applyGoal) set.mainGoal = plan.mainGoal;
    if (Object.keys(set).length)
      await User.updateOne({ _id: userId }, { $set: set }, { runValidators: true });
    await rescoreAll(userId);
  }

  return {
    dryRun: opts.dryRun,
    mode: opts.mode,
    counts: plan.counts,
    skipped: plan.skipped,
    settings: applySettings,
    mainGoal: applyGoal,
  };
}
