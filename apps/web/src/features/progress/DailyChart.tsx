import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DayStatDto } from '@lockin/shared';
import { shortDate, weekdayShort } from '../../lib/dates';

interface Row {
  date: string;
  label: string;
  score: number | null;
  done: number;
  total: number;
  missed: number;
}

function TooltipBody({
  active,
  payload,
  streakAt,
}: {
  active?: boolean;
  payload?: Array<{ payload: Row }>;
  streakAt: number;
}) {
  const row = active ? payload?.[0]?.payload : undefined;
  if (!row) return null;
  return (
    <div className="rounded-xl border-2 border-line bg-surface px-3 py-2 text-sm shadow-lg">
      <p className="font-semibold text-ink">
        {weekdayShort(row.date)} {shortDate(row.date)}
      </p>
      {row.score == null ? (
        <p className="text-muted">No plan</p>
      ) : (
        <>
          <p className="text-ink">
            Score <b>{row.score}%</b> {row.score >= streakAt ? '· counts for streak' : ''}
          </p>
          <p className="text-muted">
            {row.done}/{row.total} done{row.missed ? `, ${row.missed} missed` : ''}
          </p>
        </>
      )}
    </div>
  );
}

/** Last N days' scores as columns (one series, so no legend), with the streak threshold as a reference line. */
export function DailyChart({ days, streakAt }: { days: DayStatDto[]; streakAt: number }) {
  const rows: Row[] = days.map((d) => ({
    date: d.date,
    label: shortDate(d.date),
    score: d.score,
    done: d.done,
    total: d.total,
    missed: d.missed,
  }));
  return (
    <div className="h-64 w-full text-muted">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 16, right: 56, bottom: 0, left: -16 }} barCategoryGap={2}>
          <CartesianGrid vertical={false} stroke="var(--line-2)" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={{ stroke: 'var(--line)' }}
            tick={{ fill: 'var(--muted)', fontSize: 11 }}
            interval="preserveStartEnd"
            minTickGap={24}
          />
          <YAxis
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            tickLine={false}
            axisLine={false}
            tick={{ fill: 'var(--muted)', fontSize: 11 }}
            tickFormatter={(v: number) => `${v}%`}
          />
          <Tooltip
            cursor={{ fill: 'var(--line-2)', opacity: 0.6 }}
            content={(p) => (
              <TooltipBody
                active={p.active}
                payload={p.payload as unknown as Array<{ payload: Row }>}
                streakAt={streakAt}
              />
            )}
            isAnimationActive={false}
          />
          <Bar
            dataKey="score"
            fill="var(--chart-bar)"
            radius={[4, 4, 0, 0]}
            maxBarSize={24}
            isAnimationActive={false}
          />
          <ReferenceLine
            y={streakAt}
            stroke="var(--muted)"
            strokeWidth={1.5}
            strokeDasharray="6 4"
            ifOverflow="extendDomain"
            label={{ value: `Streak ${streakAt}%`, position: 'right', fill: 'var(--muted)', fontSize: 11 }}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
