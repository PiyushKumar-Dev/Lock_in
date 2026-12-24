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

export interface MiniBar {
  label: string;
  title: string;
  value: number;
}

/** One series of daily values (so no legend) with an optional dashed target line and a hover tooltip. */
export function MiniBarChart({
  rows,
  target,
  unit,
  targetLabel = 'Target',
}: {
  rows: MiniBar[];
  target?: number | null;
  unit: string;
  targetLabel?: string;
}) {
  return (
    <div className="h-48 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 16, right: target ? 72 : 8, bottom: 0, left: -12 }}>
          <CartesianGrid vertical={false} stroke="var(--line-2)" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={{ stroke: 'var(--line)' }}
            tick={{ fill: 'var(--muted)', fontSize: 11 }}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            tick={{ fill: 'var(--muted)', fontSize: 11 }}
            allowDecimals={false}
          />
          <Tooltip
            cursor={{ fill: 'var(--line-2)', opacity: 0.6 }}
            isAnimationActive={false}
            content={(p) => {
              const row = p.active ? (p.payload?.[0]?.payload as MiniBar | undefined) : undefined;
              if (!row) return null;
              return (
                <div className="rounded-xl border-2 border-line bg-surface px-3 py-2 text-sm shadow-lg">
                  <p className="font-semibold text-ink">{row.title}</p>
                  <p className="text-ink">
                    <b>{row.value}</b> {unit}
                    {target ? ` of ${target} ${unit}` : ''}
                  </p>
                </div>
              );
            }}
          />
          <Bar
            dataKey="value"
            fill="var(--chart-bar)"
            radius={[4, 4, 0, 0]}
            maxBarSize={24}
            isAnimationActive={false}
          />
          {!!target && (
            <ReferenceLine
              y={target}
              stroke="var(--muted)"
              strokeWidth={1.5}
              strokeDasharray="6 4"
              ifOverflow="extendDomain"
              label={{
                value: `${targetLabel} ${target}`,
                position: 'right',
                fill: 'var(--muted)',
                fontSize: 11,
              }}
            />
          )}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
