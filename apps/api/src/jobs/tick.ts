import type { Types } from 'mongoose';
import {
  addDays,
  dateRange,
  mondayOf,
  nowIn,
  periodScore,
  RANK_MIN_DAYS,
  streakMilestone,
} from '@lockin/shared';
import { DailyScore } from '../models/DailyScore.js';
import { User } from '../models/User.js';
import { logger } from '../lib/logger.js';
import { recomputeDay, refreshStreak } from '../modules/scores/service.js';
import { addEvent, notify } from '../modules/activity/service.js';
import { clearLeaderboardCache, getBoard } from '../modules/leaderboards/service.js';

/** Local hour for the "streak at risk" reminder, and for the "X passed you" check. */
export const STREAK_RISK_HOUR = 20;
export const PASSED_HOUR = 21;
/** How far back a first or late run catches up on unfinalised days. */
const CATCH_UP_DAYS = 7;

type TickUser = {
  _id: Types.ObjectId;
  timezone: string;
  emailVerified: boolean;
  settings?: { streakAt?: number | null } | null;
  stats?: {
    lastFinalised?: string | null;
    bestWeekScore?: number | null;
    boardBelow?: string[] | null;
  } | null;
  createdAt: Date;
};

/**
 * Finalises every day that has ended for this person: re-scores it one last time, marks it final,
 * and posts milestones (100% day, streak milestone, best week). Safe to run again: events are deduplicated.
 */
async function finalise(u: TickUser, today: string) {
  const id = String(u._id);
  const yesterday = addDays(today, -1);
  const joined = nowIn(u.timezone, u.createdAt).date;
  const last = u.stats?.lastFinalised ?? null;
  if (last && last >= yesterday) return;
  let from = last ? addDays(last, 1) : yesterday;
  if (from < addDays(yesterday, -(CATCH_UP_DAYS - 1))) from = addDays(yesterday, -(CATCH_UP_DAYS - 1));
  if (from < joined) from = joined;
  const dates = from <= yesterday ? dateRange(from, yesterday) : [];

  for (const d of dates) {
    const s = await recomputeDay(id, d, { skipStreak: true });
    if (s.total > 0) await DailyScore.updateOne({ userId: u._id, date: d }, { $set: { final: true } });
    if (s.score === 100 && s.qualifies)
      await addEvent(id, 'perfect_day', { date: d }, { dedupeKey: `perfect:${id}:${d}` });
    // A week ends on Sunday: was it your best yet?
    if (d === addDays(mondayOf(d), 6)) await bestWeek(u, d);
  }
  const streakAt = u.settings?.streakAt ?? 60;
  const s = await refreshStreak(id, u.timezone, streakAt);
  // Post a milestone if yesterday brought the streak up to it. A free day leaves the count as it was, so
  // the day after one must not post the same milestone again.
  const kept = (s.scores.find((r) => r.date === yesterday)?.score ?? -1) >= streakAt;
  const m = kept && streakMilestone(s.current);
  if (m)
    await addEvent(
      id,
      'streak',
      { days: m },
      { dedupeKey: `streak:${id}:${m}:${addDays(yesterday, 1 - m)}` },
    );
  await User.updateOne({ _id: u._id }, { $set: { 'stats.lastFinalised': yesterday } });
}

async function bestWeek(u: TickUser, sunday: string) {
  const id = String(u._id);
  const monday = mondayOf(sunday);
  const rows = await DailyScore.find({ userId: u._id, date: { $gte: monday, $lte: sunday } }).lean();
  if (rows.filter((r) => r.qualifies).length < RANK_MIN_DAYS) return;
  const score = periodScore(rows.map((r) => ({ credit: r.credit, missed: r.missed, total: r.total })));
  const best = u.stats?.bestWeekScore ?? 0;
  if (score == null || score <= best) return;
  await User.updateOne({ _id: u._id }, { $max: { 'stats.bestWeekScore': score } });
  if (best > 0) await addEvent(id, 'best_week', { monday, score }, { dedupeKey: `bestweek:${id}:${monday}` });
}

/** 8 PM: today is still below the streak line and there's a streak to lose. */
async function streakRisk(u: TickUser, today: string) {
  const id = String(u._id);
  const streakAt = u.settings?.streakAt ?? 60;
  const s = await refreshStreak(id, u.timezone, streakAt);
  const score = s.scores.find((r) => r.date === today)?.score ?? null;
  if (s.current > 0 && (score == null || score < streakAt))
    await notify(id, 'streak_risk', {
      // With a free day to spare, missing today costs that day and not the streak.
      payload: { streak: s.current, streakAt, score, freeDayOn: s.freeDayOn },
      dedupeKey: `risk:${id}:${today}`,
    });
}

/** 9 PM: friends who were below you on this week's board yesterday evening and are above you now. */
async function passedYou(u: TickUser, today: string) {
  if (!u.emailVerified) return;
  const id = String(u._id);
  const board = await getBoard(id, 'friends', 'week');
  // Everyone with a score this week counts (being "ranked" needs 3 days, too late for early in the week).
  const ranked = board.rows.filter((r) => r.cs != null);
  const myIdx = ranked.findIndex((r) => r.userId === id);
  const below = myIdx < 0 ? [] : ranked.slice(myIdx + 1).map((r) => r.userId);
  const above = new Set(
    myIdx < 0 ? ranked.map((r) => r.userId) : ranked.slice(0, myIdx).map((r) => r.userId),
  );
  // Only compare within the same week (the board starts fresh every Monday).
  const before = today === mondayOf(today) ? [] : (u.stats?.boardBelow ?? []);
  for (const other of before)
    if (above.has(other))
      await notify(id, 'passed_you', {
        actorId: other,
        payload: { period: 'week' },
        dedupeKey: `passed:${id}:${other}:${today}`,
      });
  await User.updateOne({ _id: u._id }, { $set: { 'stats.boardBelow': below } });
}

/**
 * The hourly job. Everyone has their own time zone, so there's no single "night": each run handles
 * whoever's local midnight has passed since their last run, and whoever it's 8 PM / 9 PM for right now.
 * Runs from node-cron inside the server (every hour, minute 0) and can also be triggered over HTTP
 * (POST /api/v1/internal/cron/tick with the CRON_SECRET header) by an outside scheduler.
 */
export async function runTick(now = new Date()) {
  const started = Date.now();
  const counts = { users: 0, finalised: 0, risk: 0, passed: 0, errors: 0 };
  clearLeaderboardCache();
  const cursor = User.find({}, { timezone: 1, emailVerified: 1, settings: 1, stats: 1, createdAt: 1 })
    .lean()
    .cursor();
  for await (const doc of cursor) {
    const u = doc as unknown as TickUser;
    counts.users++;
    try {
      const local = nowIn(u.timezone, now);
      if ((u.stats?.lastFinalised ?? '') < addDays(local.date, -1)) {
        await finalise(u, local.date);
        counts.finalised++;
      }
      const hour = Number(local.time.slice(0, 2));
      if (hour === STREAK_RISK_HOUR) {
        await streakRisk(u, local.date);
        counts.risk++;
      }
      if (hour === PASSED_HOUR) {
        await passedYou(u, local.date);
        counts.passed++;
      }
    } catch (err) {
      counts.errors++;
      logger.error({ err, userId: String(u._id) }, 'tick failed for user');
    }
  }
  clearLeaderboardCache();
  logger.info({ ...counts, ms: Date.now() - started }, 'cron tick');
  return counts;
}
