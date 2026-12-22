import { Router } from 'express';
import { dateParams, freeGaps, rangeQuery, schedule, yearQuery, type StreakDto } from '@lockin/shared';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { notFound } from '../../lib/errors.js';
import { params, uid } from '../../lib/http.js';
import { User } from '../../models/User.js';
import { getDay } from '../days/service.js';
import { refreshStreak } from '../scores/service.js';
import * as stats from './service.js';

export function statsRouter() {
  const r = Router();
  r.use(requireAuth);

  /** Day score plus each block's timing (late, saved, lost, gaps), computed on the server. */
  r.get('/day/:date', validate({ params: dateParams }), async (req, res) => {
    const userId = uid(req);
    const user = await User.findById(userId, { settings: 1 }).lean();
    if (!user) throw notFound('User not found');
    const day = await getDay(userId, params<{ date: string }>(req).date);
    const timings = schedule(day.blocks, user.settings?.dayStart ?? undefined);
    res.json({
      date: day.date,
      score: day.score,
      freeGapMin: freeGaps(timings),
      blocks: day.blocks.map((b, i) => ({ id: b.id, ...timings[i] })),
    });
  });

  r.get('/streak', async (req, res) => {
    const userId = uid(req);
    const user = await User.findById(userId, { timezone: 1, settings: 1 }).lean();
    if (!user) throw notFound('User not found');
    const streakAt = user.settings?.streakAt ?? 60;
    const s = await refreshStreak(userId, user.timezone, streakAt);
    const todayScore = s.scores.find((x) => x.date === s.today)?.score ?? null;
    const body: StreakDto = {
      current: s.current,
      best: Math.max(s.best, (await User.findById(userId, { stats: 1 }).lean())?.stats?.bestStreak ?? 0),
      streakAt,
      today: { date: s.today, score: todayScore, onLine: todayScore != null && todayScore >= streakAt },
    };
    res.json(body);
  });

  r.get('/range', validate({ query: rangeQuery }), async (req, res) => {
    const q = req.validated!.query as { from: string; to: string };
    res.json(await stats.range(uid(req), q.from, q.to));
  });

  r.get('/heatmap', validate({ query: yearQuery }), async (req, res) => {
    res.json(await stats.heatmap(uid(req), (req.validated!.query as { year: number }).year));
  });

  /** Rings for Progress: today, this week, this month, each with the previous period for deltas. */
  r.get('/summary', async (req, res) => {
    res.json(await stats.summary(uid(req)));
  });

  return r;
}
