import type { Types } from 'mongoose';
import {
  addDays,
  compareRank,
  consistencyScore,
  dateRange,
  nowIn,
  periodWindow,
  type LeaderboardRowDto,
  type LeaderboardScope,
  type Period,
  type UserCardDto,
} from '@lockin/shared';
import { DailyScore } from '../../models/DailyScore.js';
import { Group } from '../../models/Group.js';
import { User } from '../../models/User.js';
import { notFound } from '../../lib/errors.js';
import { blockedIds, CARD_FIELDS, friendIds, oid, toCard } from '../social/access.js';
import { TtlLru } from './cache.js';

/** A row before "me" is known, so one cached board serves every viewer. */
export interface BoardRow extends Omit<LeaderboardRowDto, 'me'> {
  userId: string;
}
export interface Board {
  rows: BoardRow[];
  updatedAt: string;
}

const cache = new TtlLru<Board>(500, 60_000);
/** Tests and the hourly job use this to see fresh numbers immediately. */
export const clearLeaderboardCache = () => cache.clear();

type Candidate = {
  _id: Types.ObjectId;
  username: string;
  displayName: string;
  avatarUrl?: string | null;
  timezone: string;
  emailVerified: boolean;
  privacy?: { profile?: string | null; showStreak?: boolean | null; showDayScore?: boolean | null } | null;
  stats?: { currentStreak?: number | null } | null;
  createdAt: Date;
};
const FIELDS = { ...CARD_FIELDS, timezone: 1, emailVerified: 1, privacy: 1, stats: 1, createdAt: 1 };

/**
 * Builds one board from DailyScore rows (scores are always the server's own numbers).
 * Each person's week/month follows their own calendar and time zone.
 */
export async function computeBoard(people: Candidate[], period: Period, now = new Date()): Promise<Board> {
  const plan = people.map((u) => {
    const today = nowIn(u.timezone, now).date;
    const joined = nowIn(u.timezone, u.createdAt).date;
    return { u, today, w: periodWindow(period, today, joined), sparkFrom: addDays(today, -6) };
  });
  if (!plan.length) return { rows: [], updatedAt: now.toISOString() };
  const minFrom = plan
    .map((p) => [p.w.previous?.from ?? p.w.from, p.w.from, p.sparkFrom].sort()[0]!)
    .sort()[0]!;
  const maxTo = plan
    .map((p) => p.today)
    .sort()
    .at(-1)!;
  const scores = await DailyScore.find(
    { userId: { $in: people.map((u) => u._id) }, date: { $gte: minFrom, $lte: maxTo } },
    { userId: 1, date: 1, score: 1, qualifies: 1, _id: 0 },
  ).lean();
  const byUser = new Map<string, Map<string, { score: number | null; qualifies: boolean }>>();
  for (const s of scores) {
    const k = String(s.userId);
    if (!byUser.has(k)) byUser.set(k, new Map());
    byUser.get(k)!.set(s.date, { score: s.score ?? null, qualifies: Boolean(s.qualifies) });
  }

  const rows = plan.map(({ u, today, w, sparkFrom }) => {
    const mine = byUser.get(String(u._id)) ?? new Map();
    const pick = (from: string, to: string) =>
      dateRange(from, to).flatMap((d) => (mine.has(d) ? [mine.get(d)!] : []));
    const now_ = consistencyScore(pick(w.from, w.to), w.elapsed);
    const prev = w.previous
      ? consistencyScore(pick(w.previous.from, w.previous.to), w.previous.elapsed)
      : null;
    const streak = u.stats?.currentStreak ?? 0;
    return {
      userId: String(u._id),
      user: toCard(u) as UserCardDto,
      cs: now_.cs,
      ranked: now_.ranked,
      activeDays: now_.activeDays,
      streakSort: streak,
      streak: u.privacy?.showStreak === false ? undefined : streak,
      delta: now_.cs != null && prev?.cs != null ? Math.round((now_.cs - prev.cs) * 10) / 10 : null,
      spark:
        u.privacy?.showDayScore === false
          ? undefined
          : dateRange(sparkFrom, today).map((d) => mine.get(d)?.score ?? null),
      joinedAt: u.createdAt.toISOString(),
    };
  });
  rows.sort((a, b) => compareRank({ ...a, streak: a.streakSort }, { ...b, streak: b.streakSort }));
  let rank = 0;
  return {
    rows: rows.map(({ ranked, streakSort: _s, joinedAt: _j, ...r }) => ({
      ...r,
      rank: ranked ? ++rank : null,
    })),
    updatedAt: now.toISOString(),
  };
}

/**
 * Who belongs on a board. Unconfirmed emails never appear, and a private profile appears only to its owner.
 * The global and country boards are public profiles only; a country board also needs the person to have
 * chosen that country. `target` is the group id or the country code.
 */
async function candidates(scope: LeaderboardScope, viewer: string, target?: string): Promise<Candidate[]> {
  const find = (filter: object) =>
    User.find({ ...filter, emailVerified: true }, FIELDS).lean() as unknown as Promise<Candidate[]>;
  const notPrivate = { $or: [{ _id: oid(viewer) }, { 'privacy.profile': { $ne: 'private' } }] };
  if (scope === 'friends')
    return find({ _id: { $in: [oid(viewer), ...(await friendIds(viewer))] }, ...notPrivate });
  if (scope === 'group') {
    const g = await Group.findOne({ _id: target, 'members.userId': oid(viewer) }, { members: 1 }).lean();
    if (!g) throw notFound('Group not found');
    return find({ _id: { $in: g.members.map((m) => m.userId) }, ...notPrivate });
  }
  if (scope === 'country') return target ? find({ country: target, 'privacy.profile': 'public' }) : [];
  return find({ 'privacy.profile': 'public' });
}

export async function getBoard(viewer: string, scope: LeaderboardScope, period: Period, target?: string) {
  // Friends and group boards differ per viewer (your own row shows even if you're private).
  const key = [scope, target ?? '', scope === 'friends' || scope === 'group' ? viewer : '*', period].join(
    ':',
  );
  let board = cache.get(key);
  if (!board) {
    board = await computeBoard(await candidates(scope, viewer, target), period);
    cache.set(key, board);
  } else if (scope === 'group') {
    // You may have left the group since this board was cached.
    if (!(await Group.exists({ _id: target, 'members.userId': oid(viewer) })))
      throw notFound('Group not found');
  }
  if (scope === 'friends' || scope === 'group') return board;
  // On the open boards, people in a block with you are left out (their rank numbers stay the same).
  const hidden = new Set((await blockedIds(viewer)).map(String));
  return hidden.size ? { ...board, rows: board.rows.filter((r) => !hidden.has(r.userId)) } : board;
}
