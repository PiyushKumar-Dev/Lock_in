import { addDays, dateRange, mondayOf, monthDates } from './time.js';

/**
 * The Consistency Score (CS) that ranks leaderboards, and the rules around it.
 *
 * CS = 0.7 × (average score of your qualifying days) + 0.3 × (qualifying days ÷ days so far in the period × 100)
 *
 * - A day "qualifies" (anti-gaming) if it has ≥ 240 planned minutes or ≥ 5 items (see `dayTotals`).
 *   Planning one tiny block and ticking it can't put anyone on top.
 * - You need 3 qualifying days in the period to be ranked; until then you show as "Not ranked yet".
 * - Ties: longer current streak first, then whoever signed up earlier.
 */
export const RANK_MIN_DAYS = 3;
export const CS_WEIGHT_AVG = 0.7;
export const CS_WEIGHT_ACTIVE = 0.3;
export const STREAK_MILESTONES = [3, 7, 14, 30, 50, 100] as const;
export const PERIODS = ['week', 'month', 'all'] as const;
export type Period = (typeof PERIODS)[number];

export interface CsDay {
  score: number | null;
  qualifies: boolean;
}

export interface CsResult {
  cs: number | null;
  /** Average score of the qualifying days. */
  avg: number | null;
  activeDays: number;
  ranked: boolean;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function consistencyScore(days: readonly CsDay[], daysElapsed: number): CsResult {
  const q = days.filter((d) => d.qualifies && d.score != null);
  if (q.length === 0 || daysElapsed <= 0) return { cs: null, avg: null, activeDays: 0, ranked: false };
  const avg = q.reduce((a, d) => a + d.score!, 0) / q.length;
  const active = Math.min(100, (q.length / daysElapsed) * 100);
  return {
    cs: round1(CS_WEIGHT_AVG * avg + CS_WEIGHT_ACTIVE * active),
    avg: round1(avg),
    activeDays: q.length,
    ranked: q.length >= RANK_MIN_DAYS,
  };
}

export interface PeriodWindow {
  from: string;
  to: string;
  /** Days from the start of the period up to and including today. */
  elapsed: number;
  /** The whole previous period (for the ▲/▼ change), or null for "all time". */
  previous: { from: string; to: string; elapsed: number } | null;
}

/**
 * The dates a period covers for one person, in their own calendar (weeks start Monday).
 * `joined` is their sign-up date: "all time" starts there, and no period starts before it.
 */
export function periodWindow(period: Period, today: string, joined: string): PeriodWindow {
  const len = (from: string, to: string) => dateRange(from, to).length;
  const clamp = (from: string) => (from < joined ? joined : from);
  if (period === 'all') {
    const from = joined <= today ? joined : today;
    return { from, to: today, elapsed: len(from, today), previous: null };
  }
  let start: string, prevFrom: string, prevTo: string;
  if (period === 'week') {
    start = mondayOf(today);
    prevFrom = addDays(start, -7);
    prevTo = addDays(start, -1);
  } else {
    start = `${today.slice(0, 7)}-01`;
    prevTo = addDays(start, -1);
    prevFrom = monthDates(prevTo.slice(0, 7))[0]!;
  }
  const from = clamp(start) > today ? today : clamp(start);
  const pFrom = clamp(prevFrom);
  return {
    from,
    to: today,
    elapsed: len(from, today),
    previous: pFrom <= prevTo ? { from: pFrom, to: prevTo, elapsed: len(pFrom, prevTo) } : null,
  };
}

export interface RankSortable {
  cs: number | null;
  ranked: boolean;
  streak: number;
  joinedAt: string;
}

/** Ranked people first (by CS, then streak, then earlier sign-up); then everyone not ranked yet. */
export function compareRank(a: RankSortable, b: RankSortable): number {
  if (a.ranked !== b.ranked) return a.ranked ? -1 : 1;
  const csA = a.cs ?? -1;
  const csB = b.cs ?? -1;
  if (csA !== csB) return csB - csA;
  if (b.streak !== a.streak) return b.streak - a.streak;
  return a.joinedAt.localeCompare(b.joinedAt);
}

/** The streak milestone just reached, if `current` is one of them. */
export const streakMilestone = (current: number) =>
  (STREAK_MILESTONES as readonly number[]).includes(current) ? current : null;
