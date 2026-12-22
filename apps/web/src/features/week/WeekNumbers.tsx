import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { metricMet, type MetricDto } from '@lockin/shared';
import { healthApi, hk } from '../../api/health';
import { EditableNumber } from '../../components/ui/Editable';
import { cn } from '../../lib/cn';
import { weekdayShort } from '../../lib/dates';

/** Week totals: sum for "higher is better" numbers, daily average for "lower is better" ones. */
export function weekAggregate(m: Pick<MetricDto, 'better'>, vals: number[]) {
  if (!vals.length) return null;
  const sum = vals.reduce((a, b) => a + b, 0);
  return Math.round((m.better === 'lower' ? sum / vals.length : sum) * 10) / 10;
}

/** The "daily numbers" grid for a week: one row per number, one editable cell per day. */
export function WeekNumbers({ dates }: { dates: string[] }) {
  const qc = useQueryClient();
  const from = dates[0]!;
  const to = dates[dates.length - 1]!;
  const metrics = useQuery({ queryKey: hk.metrics, queryFn: healthApi.metrics });
  const logs = useQuery({ queryKey: hk.metricLogs(from, to), queryFn: () => healthApi.metricLogs(from, to) });
  const byDate = new Map((logs.data ?? []).map((l) => [l.date, l.values]));
  const save = useMutation({
    mutationFn: ({ d, id, v }: { d: string; id: string; v: number | null }) =>
      healthApi.putMetricLog(d, { [id]: v }),
    onSettled: () => qc.invalidateQueries({ queryKey: ['metricLogs'] }),
  });

  if (!metrics.data?.length)
    return (
      <p className="text-sm text-muted">
        Track numbers like problems solved or screen time.{' '}
        <Link to="/settings/numbers" className="font-medium text-board-3 underline dark:text-gold">
          Add them in Settings
        </Link>
        .
      </p>
    );

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm">
        <thead>
          <tr className="text-xs text-muted">
            <th className="pb-2 text-left font-medium">Number</th>
            {dates.map((d) => (
              <th key={d} className="pb-2 text-right font-medium">
                {weekdayShort(d)} {Number(d.slice(8))}
              </th>
            ))}
            <th className="pb-2 text-right font-medium">Week</th>
          </tr>
        </thead>
        <tbody>
          {metrics.data.map((m) => {
            const vals = dates.map((d) => byDate.get(d)?.[m.id]).filter((v): v is number => v != null);
            const agg = weekAggregate(m, vals);
            return (
              <tr key={m.id} className="border-t border-line-2">
                <th scope="row" className="py-1 pr-2 text-left font-medium">
                  {m.name}
                  {m.unit && <span className="font-normal text-muted"> ({m.unit})</span>}
                  {m.target != null && (
                    <span className="block text-xs font-normal text-muted">
                      {m.better === 'lower' ? `at most ${m.target} a day` : `${m.target} a day`}
                    </span>
                  )}
                </th>
                {dates.map((d) => {
                  const v = byDate.get(d)?.[m.id];
                  const met = metricMet(m, v);
                  return (
                    <td key={d} className="w-20 py-1 pl-1">
                      <EditableNumber
                        label={`${m.name} on ${d}`}
                        value={v ?? null}
                        min={-1e9}
                        max={1e9}
                        decimals={2}
                        step={1}
                        onCommit={(x) => save.mutate({ d, id: m.id, v: x })}
                        className={cn(met === true && 'bg-good/10', met === false && 'bg-bad/10')}
                      />
                    </td>
                  );
                })}
                <td className="py-1 pl-2 text-right tabular-nums">
                  {agg ?? '–'}{' '}
                  <span className="text-xs text-muted">{m.better === 'lower' ? 'avg' : 'total'}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
