import { Types } from 'mongoose';
import {
  addDays,
  addMonths,
  dateRange,
  mondayOf,
  monthDates,
  periodScore,
  type DayStatDto,
  type PeriodDto,
  type RangeDto,
  type SummaryDto,
} from '@lockin/shared';
import { DailyScore } from '../../models/DailyScore.js';
import { Task } from '../../models/Task.js';
import { badRequest } from '../../lib/errors.js';
import { userClock } from '../../lib/userTime.js';
import { refreshStreak } from '../scores/service.js';

const MAX_RANGE_DAYS = 400;

type Row = {
  date: string;
  score: number | null;
  credit: number;
  missed: number;
  done: number;
  total: number;
  plannedMin: number;
  qualifies: boolean;
};

async function scoreRows(userId: string, from: string, to: string): Promise<Map<string, Row>> {
  const rows = await DailyScore.find(
    { userId: new Types.ObjectId(userId), date: { $gte: from, $lte: to } },
    { _id: 0, userId: 0 },
  ).lean();
  return new Map(rows.map((r) => [r.date, r as unknown as Row]));
}

export function period(rows: Map<string, Row>, dates: string[]): PeriodDto {
  const xs = dates.map((d) => rows.get(d)).filter((x): x is Row => Boolean(x));
  return {
    score: periodScore(xs),
    done: xs.reduce((a, x) => a + x.done, 0),
    total: xs.reduce((a, x) => a + x.total, 0),
    missed: xs.reduce((a, x) => a + x.missed, 0),
  };
}

export async function range(userId: string, from: string, to: string): Promise<RangeDto> {
  if (to < from) throw badRequest('`to` must be on or after `from`');
  const dates = dateRange(from, to);
  if (dates.length > MAX_RANGE_DAYS) throw badRequest(`At most ${MAX_RANGE_DAYS} days at a time`);
  const [rows, due] = await Promise.all([
    scoreRows(userId, from, to),
    Task.aggregate<{ _id: string; n: number }>([
      { $match: { userId: new Types.ObjectId(userId), done: false, due: { $gte: from, $lte: to } } },
      { $group: { _id: '$due', n: { $sum: 1 } } },
    ]),
  ]);
  const dueBy = new Map(due.map((d) => [d._id, d.n]));
  const days: DayStatDto[] = dates.map((date) => {
    const r = rows.get(date);
    return {
      date,
      score: r?.score ?? null,
      done: r?.done ?? 0,
      total: r?.total ?? 0,
      missed: r?.missed ?? 0,
      plannedMin: r?.plannedMin ?? 0,
      qualifies: r?.qualifies ?? false,
      tasksDue: dueBy.get(date) ?? 0,
    };
  });
  return { from, to, days, period: period(rows, dates) };
}

export async function heatmap(userId: string, year: number) {
  const rows = await scoreRows(userId, `${year}-01-01`, `${year}-12-31`);
  return {
    year,
    days: [...rows.values()]
      .map((r) => ({ date: r.date, score: r.score }))
      .sort((a, b) => (a.date < b.date ? -1 : 1)),
  };
}

export async function summary(userId: string): Promise<SummaryDto> {
  const c = await userClock(userId);
  const t = c.today;
  const mon = mondayOf(t);
  const week = dateRange(mon, addDays(mon, 6));
  const lastWeek = week.map((d) => addDays(d, -7));
  const ym = t.slice(0, 7);
  const month = monthDates(ym);
  const lastMonth = monthDates(addMonths(ym, -1));
  const rows = await scoreRows(
    userId,
    lastMonth[0]! < lastWeek[0]! ? lastMonth[0]! : lastWeek[0]!,
    month.at(-1)! > week[6]! ? month.at(-1)! : week[6]!,
  );
  const s = await refreshStreak(userId, c.timezone, c.streakAt);
  const td = rows.get(t);
  return {
    today: t,
    streakAt: c.streakAt,
    day: {
      today: td?.score ?? null,
      yesterday: rows.get(addDays(t, -1))?.score ?? null,
      done: td?.done ?? 0,
      total: td?.total ?? 0,
      missed: td?.missed ?? 0,
    },
    week: { ...period(rows, week), previous: period(rows, lastWeek) },
    month: { ...period(rows, month), previous: period(rows, lastMonth) },
    streak: { current: s.current, best: s.best },
  };
}
