import { Router } from 'express';
import {
  addDays,
  mondayOf,
  nowIn,
  periodWindow,
  reportQuery,
  summariseReport,
  searchQuery,
  userDayParams,
  usernameParams,
  type PersonDto,
  type ProfileDto,
  type ProfileStatsDto,
  type ReportDto,
  type ReportPeriod,
  type SharedDayDto,
} from '@lockin/shared';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { notFound } from '../../lib/errors.js';
import { shownBestStreak } from '../../lib/streak.js';
import { params, uid } from '../../lib/http.js';
import { User } from '../../models/User.js';
import { Day } from '../../models/Day.js';
import { DailyScore } from '../../models/DailyScore.js';
import { Category } from '../../models/Category.js';
import { Group } from '../../models/Group.js';
import { Friendship } from '../../models/Friendship.js';
import { heatmap, range } from '../stats/service.js';
import {
  blockedIds,
  canOpenProfile,
  canSeeStats,
  CARD_FIELDS,
  linkBetween,
  linksTo,
  oid,
  toCard,
} from './access.js';

const SEARCH_LIMIT = 20;
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Loads someone by username and checks the viewer may open their profile; 404 otherwise. */
async function openProfile(viewer: string, username: string) {
  const u = await User.findOne({ username }).lean();
  if (!u) throw notFound('No one with that username');
  const link = await linkBetween(viewer, String(u._id));
  const visibility = u.privacy?.profile ?? 'friends';
  if (!canOpenProfile(visibility, link)) throw notFound('No one with that username');
  return { u, link, visibility, stats: canSeeStats(visibility, link) };
}

/** Only the numbers the owner switched on in Settings → Privacy (you always see all of your own). */
async function sharedStats(u: Awaited<ReturnType<typeof openProfile>>['u'], self: boolean) {
  const id = String(u._id);
  const p = u.privacy!;
  const today = nowIn(u.timezone).date;
  const out: ProfileStatsDto = {};
  const jobs: Promise<unknown>[] = [];
  if (self || p.showDayScore)
    jobs.push(
      DailyScore.findOne({ userId: u._id, date: today }, { score: 1 })
        .lean()
        .then((r) => (out.today = { date: today, score: r?.score ?? null })),
    );
  if (self || p.showStreak)
    out.streak = { current: u.stats?.currentStreak ?? 0, best: shownBestStreak(u.stats) };
  if (self || p.showWeekScore) {
    const monday = mondayOf(today);
    jobs.push(
      range(id, monday, addDays(monday, 6)).then((r) => (out.week = { monday, score: r.period.score })),
    );
  }
  if (self || p.showMainGoal) {
    const g = u.mainGoal;
    out.mainGoal = g
      ? {
          title: g.title,
          targetDate: g.targetDate ?? null,
          done: g.done,
          doneAt: g.doneAt ? new Date(g.doneAt).toISOString() : null,
          company: g.company ?? null,
        }
      : null;
  }
  if (self || p.showAbout) out.about = { role: u.about?.role ?? null, focus: u.about?.focus ?? null };
  if (self || p.showHeatmap) {
    out.streakAt = u.settings?.streakAt ?? 60;
    jobs.push(
      heatmap(id, Number(today.slice(0, 4))).then((h) => {
        // "Today's day score" is its own switch, so today is left out of the history when it's off.
        out.heatmap = self || p.showDayScore ? h.days : h.days.filter((d) => d.date !== today);
      }),
    );
  }
  out.sharesDayPlan = self || Boolean(p.shareDayPlan);
  await Promise.all(jobs);
  return out;
}

export function usersRouter() {
  const r = Router();
  r.use(requireAuth);

  /**
   * Find people by the start of their username or display name. Leaves out you, private profiles,
   * people with an unconfirmed email (keeps throwaway spam accounts out) and anyone blocked either way.
   */
  r.get('/search', validate({ query: searchQuery }), async (req, res) => {
    const me = uid(req);
    const { q, cursor } = req.validated!.query as { q: string; cursor?: string };
    const re = new RegExp(`^${escapeRe(q.replace(/^@/, ''))}`, 'i');
    const hidden = [oid(me), ...(await blockedIds(me))];
    const rows = await User.find(
      {
        _id: { $nin: hidden },
        'privacy.profile': { $ne: 'private' },
        emailVerified: true,
        $or: [{ username: re }, { displayName: re }],
        ...(cursor ? { username: { $gt: cursor } } : {}),
      },
      CARD_FIELDS,
    )
      .sort({ username: 1 })
      .limit(SEARCH_LIMIT + 1)
      .lean();
    const page = rows.slice(0, SEARCH_LIMIT);
    const links = await linksTo(
      me,
      page.map((u) => u._id),
    );
    const items: PersonDto[] = page.map((u) => {
      const link = links.get(String(u._id));
      return { ...toCard(u), relation: link?.relation ?? 'none', requestId: link?.requestId ?? null };
    });
    res.json({ items, nextCursor: rows.length > SEARCH_LIMIT ? items.at(-1)!.username : null });
  });

  r.get('/:username', validate({ params: usernameParams }), async (req, res) => {
    const me = uid(req);
    const { u, link, visibility, stats } = await openProfile(me, params<{ username: string }>(req).username);
    const id = u._id;
    const [friendCount, common] = await Promise.all([
      Friendship.countDocuments({ status: 'accepted', $or: [{ requester: id }, { addressee: id }] }),
      link.relation === 'self'
        ? Promise.resolve([])
        : Group.find({ 'members.userId': { $all: [id, oid(me)] } }, { name: 1 })
            .sort({ name: 1 })
            .lean(),
    ]);
    const dto: ProfileDto = {
      ...toCard(u),
      bio: stats ? (u.bio ?? null) : null,
      country: stats ? (u.country ?? null) : null,
      visibility,
      relation: link.relation,
      requestId: link.requestId,
      canSeeStats: stats,
      stats: stats ? await sharedStats(u, link.relation === 'self') : {},
      friendCount,
      groupsInCommon: common.map((g) => ({ id: String(g._id), name: g.name })),
      joinedAt: (u as unknown as { createdAt: Date }).createdAt.toISOString(),
    };
    res.json(dto);
  });

  /**
   * Someone's week or month so far, day by day. It holds nothing the year heatmap doesn't already show,
   * so it follows the same "daily history" switch.
   */
  r.get('/:username/report', validate({ params: usernameParams, query: reportQuery }), async (req, res) => {
    const { period } = req.validated!.query as { period: ReportPeriod };
    const { u, link, stats } = await openProfile(uid(req), params<{ username: string }>(req).username);
    const self = link.relation === 'self';
    if (!self && !(stats && u.privacy?.showHeatmap)) throw notFound('This report is not shared with you');
    const today = nowIn(u.timezone).date;
    const joined = nowIn(u.timezone, (u as unknown as { createdAt: Date }).createdAt).date;
    const w = periodWindow(period, today, joined);
    const hideToday = !self && !u.privacy?.showDayScore;
    const id = String(u._id);
    const load = async (from: string, to: string) =>
      (await range(id, from, to)).days.map((d) => ({
        date: d.date,
        score: hideToday && d.date === today ? null : d.score,
      }));
    const [days, before] = await Promise.all([
      load(w.from, w.to),
      w.previous ? load(w.previous.from, w.previous.to) : null,
    ]);
    const dto: ReportDto = {
      period,
      from: w.from,
      to: w.to,
      days,
      summary: summariseReport(days),
      previous: before && summariseReport(before),
    };
    res.json(dto);
  });

  /** A friend's day plan (titles, times, status; never notes). Only if they turned on "share my day plan". */
  r.get('/:username/day/:date', validate({ params: userDayParams }), async (req, res) => {
    const me = uid(req);
    const { username, date } = params<{ username: string; date: string }>(req);
    const { u, link, stats } = await openProfile(me, username);
    const allowed =
      link.relation === 'self' || (stats && link.relation === 'friends' && u.privacy?.shareDayPlan);
    if (!allowed) throw notFound('This day plan is not shared with you');
    const [day, score] = await Promise.all([
      Day.findOne({ userId: u._id, date }).lean(),
      DailyScore.findOne({ userId: u._id, date }, { score: 1 }).lean(),
    ]);
    const blocks = [...(day?.blocks ?? [])].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
    const catIds = [
      ...new Set(
        blocks
          .map((b) => b.categoryId)
          .filter(Boolean)
          .map(String),
      ),
    ];
    const cats = new Map(
      (await Category.find({ _id: { $in: catIds }, userId: u._id }, { name: 1, color: 1 }).lean()).map(
        (c) => [String(c._id), { name: c.name, color: c.color }],
      ),
    );
    const dto: SharedDayDto = {
      date,
      // The score only if they show their day score (you always see your own).
      score: link.relation === 'self' || u.privacy?.showDayScore !== false ? (score?.score ?? null) : null,
      blocks: blocks.map((b) => ({
        title: b.title ?? '',
        plannedMin: b.plannedMin ?? 0,
        fixedStart: b.fixedStart ?? null,
        status: b.status ?? 'pending',
        category: b.categoryId ? (cats.get(String(b.categoryId)) ?? null) : null,
      })),
    };
    res.json(dto);
  });

  return r;
}
