/**
 * Lock-in scoring rules. Ported 1:1 from the original single-user tracker, so a day scores exactly
 * the same here as it did there. Used by the web app (instant feedback) and the API (the only
 * numbers that count for leaderboards).
 */
import { hm2m } from './time.js';

export const BLOCK_STATUSES = ['pending', 'done', 'partial', 'missed'] as const;
export type BlockStatus = (typeof BLOCK_STATUSES)[number];

/** A missed block or task costs this much credit on top of earning none. */
export const MISS_PENALTY = 0.5;
/** Default day start when the user hasn't set one. */
export const DEFAULT_DAY_START = '06:00';
/** A day counts toward leaderboards only with at least this much planned… */
export const QUALIFY_MIN_PLANNED = 240;
/** …or at least this many items. */
export const QUALIFY_MIN_ITEMS = 5;

export interface ScoreBlock {
  plannedMin: number | null;
  actualMin?: number | null;
  fixedStart?: string | null;
  startedAt?: string | null;
  status: BlockStatus;
}

export interface ScoreTask {
  due?: string | null;
  done: boolean;
  missed?: boolean;
  missedOn?: string | null;
}

export interface BlockTiming {
  /** Where the plan says the block starts (minutes from the day's midnight; may exceed 1440 past midnight). */
  planStart: number;
  /** Where it actually started: startedAt if recorded, else planStart. */
  start: number;
  end: number;
  /** Minutes used for the block: actual if filled in, else planned. */
  dur: number;
  /** Minutes between the previous block's end and this plan start (negative = overlap). 0 for the first block. */
  gap: number;
  /** Minutes started after its clock time. Blocks without one are never late. */
  late: number;
  /** Late minutes that ate into a done block (never counted as saved). */
  lateLost: number;
  /** Done blocks only: planned − actual − lateLost. Negative = overran. null when not applicable. */
  saved: number | null;
  lost: number;
  credit: number;
  status: BlockStatus;
}

const num = (v: number | null | undefined): number | null => (v == null || Number.isNaN(v) ? null : v);

/** Lays out the day: each block starts where the previous one ended unless it has a fixed start. */
export function schedule(blocks: readonly ScoreBlock[], dayStart: string = DEFAULT_DAY_START): BlockTiming[] {
  const out: BlockTiming[] = [];
  const ds = hm2m(dayStart) ?? (hm2m(DEFAULT_DAY_START) as number);
  let prev: number | null = null;

  for (const b of blocks) {
    const P = num(b.plannedMin);
    const A = num(b.actualMin);
    const dur = Math.max(0, A ?? P ?? 0);

    const fx = hm2m(b.fixedStart);
    let planStart: number;
    if (fx != null) {
      planStart = fx;
      // A fixed time far "before" the previous block means the next day (e.g. Sleep 23:00 after a 22:00 block is fine,
      // but 06:30 after 23:00 is tomorrow morning).
      if (prev != null) while (planStart < prev - 720) planStart += 1440;
    } else {
      planStart = prev ?? ds;
    }
    const gap = prev == null ? 0 : planStart - prev;

    let start = planStart;
    let late = 0;
    let sa = hm2m(b.startedAt);
    if (sa != null) {
      while (sa < planStart - 720) sa += 1440;
      // Only a block with a clock time can be late. The others are done whenever their turn comes.
      if (fx != null) {
        while (sa > planStart + 720) sa -= 1440;
        late = Math.max(0, sa - planStart);
      }
      start = sa;
    }

    const st = b.status;
    const short = P != null && A != null ? P - A : 0;
    const lateLost = st === 'done' ? Math.min(late, Math.max(0, short)) : 0;
    const saved = st === 'done' && A != null && P != null ? short - lateLost : null;
    const lost =
      st === 'missed' ? (P ?? 0) : st === 'partial' && P != null ? Math.max(0, P - (A ?? P / 2)) : lateLost;

    out.push({
      planStart,
      start,
      end: start + dur,
      dur,
      gap,
      late,
      lateLost,
      saved,
      lost,
      credit: blockCredit(b, lateLost),
      status: st,
    });
    prev = start + dur;
  }
  return out;
}

/** Credit (0–1) a block earns. */
export function blockCredit(b: ScoreBlock, lateLost = 0): number {
  const P = num(b.plannedMin);
  if (b.status === 'done') return lateLost && P ? Math.max(0, (P - lateLost) / P) : 1;
  if (b.status !== 'partial') return 0;
  const A = num(b.actualMin);
  return P && A != null ? Math.max(0, Math.min(1, A / P)) : 0.5;
}

/** Minutes really spent on a block: the actual time if filled in, else the plan (half of it for "partly"). */
export function spentMin(b: Pick<ScoreBlock, 'plannedMin' | 'actualMin' | 'status'>): number {
  if (b.status !== 'done' && b.status !== 'partial') return 0;
  const planned = num(b.plannedMin) ?? 0;
  return num(b.actualMin) ?? (b.status === 'done' ? planned : Math.round(planned / 2));
}

/** The date a task is scored on: the day it was marked missed, else its due date. */
export function taskScoreDate(t: ScoreTask): string | null {
  return t.missed && !t.done && t.missedOn ? t.missedOn : (t.due ?? null);
}

/** Score % from totals: max(0, round((credit − 0.5·missed) / total · 100)), or null when nothing was planned. */
export function scorePct(credit: number, missed: number, total: number): number | null {
  return total ? Math.max(0, Math.round(((credit - MISS_PENALTY * missed) / total) * 100)) : null;
}

export interface DayTotals {
  credit: number;
  missed: number;
  done: number;
  total: number;
  plannedMin: number;
  score: number | null;
  /** Counts toward leaderboards (anti-gaming): ≥ 240 planned minutes or ≥ 5 items. */
  qualifies: boolean;
  savedMin: number;
  lostMin: number;
}

/**
 * Scores one day from its blocks and the tasks that score on it (see taskScoreDate).
 * Pass `timings` if you already called schedule() for the same blocks.
 */
export function dayTotals(
  blocks: readonly ScoreBlock[],
  tasks: readonly ScoreTask[],
  dayStart?: string,
  timings: BlockTiming[] = schedule(blocks, dayStart),
): DayTotals {
  let credit = 0;
  let missed = 0;
  let done = 0;
  let plannedMin = 0;
  let savedMin = 0;
  let lostMin = 0;
  blocks.forEach((b, i) => {
    const t = timings[i]!;
    credit += t.credit;
    if (b.status === 'missed') missed++;
    if (b.status === 'done') done++;
    plannedMin += Math.max(0, num(b.plannedMin) ?? 0);
    if (t.saved != null && t.saved > 0) savedMin += t.saved;
    lostMin += t.lost;
  });
  for (const t of tasks) {
    if (t.done) {
      credit += 1;
      done++;
    } else if (t.missed) missed++;
  }
  const total = blocks.length + tasks.length;
  return {
    credit,
    missed,
    done,
    total,
    plannedMin,
    score: scorePct(credit, missed, total),
    qualifies: plannedMin >= QUALIFY_MIN_PLANNED || total >= QUALIFY_MIN_ITEMS,
    savedMin,
    lostMin,
  };
}

/** Week / month / any period: the same formula over all items in it. 0 when nothing was planned. */
export function periodScore(days: ReadonlyArray<Pick<DayTotals, 'credit' | 'missed' | 'total'>>): number {
  let credit = 0;
  let missed = 0;
  let total = 0;
  for (const d of days) {
    credit += d.credit;
    missed += d.missed;
    total += d.total;
  }
  return scorePct(credit, missed, total) ?? 0;
}

/** Free time between blocks, in minutes (overlaps don't count as negative free time). */
export function freeGaps(timings: readonly BlockTiming[]): number {
  return timings.reduce((a, t) => a + Math.max(0, t.gap), 0);
}

/**
 * One day under the line, or without a plan, in any 7 days doesn't end a streak. It isn't counted either.
 * Set this to false to go back to the strict rule, where every such day ends it.
 */
export const STREAK_FREE_DAY = true;
const FREE_EVERY = 7;

export interface Streak {
  /** Days that reached the line in the running streak. */
  current: number;
  best: number;
  /** The free day in use: until it is 7 days old, one more missed day cuts the streak. Null = still to spare. */
  freeDayOn: string | null;
}

const DAY_MS = 86_400_000;
const dayNo = (d: string) => Math.round(Date.parse(`${d}T00:00:00Z`) / DAY_MS);
const dayStr = (n: number) => new Date(n * DAY_MS).toISOString().slice(0, 10);

/**
 * Streak = days with score ≥ streakAt, with at most one missed day in any 7 (see STREAK_FREE_DAY). Today only
 * extends the streak once it's reached the line; until then it counts up to yesterday (so it isn't "broken"
 * at 9 AM). `scores` maps "YYYY-MM-DD" → day score (null/absent = nothing planned, which is a missed day).
 */
export function computeStreak(
  scores: ReadonlyMap<string, number | null>,
  today: string,
  streakAt = 60,
  freeDay = STREAK_FREE_DAY,
): Streak {
  const kept = new Set<number>();
  for (const [d, s] of scores) if (s != null && s >= streakAt) kept.add(dayNo(d));

  const end = dayNo(today);
  const first = Math.min(end, ...kept);
  let current = 0;
  let best = 0;
  let lastMiss = -Infinity;
  let sinceMiss = 0; // days kept after lastMiss
  for (let d = first; d <= end; d++) {
    if (kept.has(d)) {
      current++;
      sinceMiss++;
      best = Math.max(best, current);
    } else if (d < end) {
      // A second missed day within a week: what is left is the run that began after the first one.
      if (!freeDay) current = 0;
      else if (d - lastMiss < FREE_EVERY) current = sinceMiss;
      lastMiss = d;
      sinceMiss = 0;
    }
  }
  const used = freeDay && current > sinceMiss && end - lastMiss < FREE_EVERY;
  return { current, best, freeDayOn: used ? dayStr(lastMiss) : null };
}
