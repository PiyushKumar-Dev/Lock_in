import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { metricMet, type MetricLogDto } from '@lockin/shared';
import { healthApi, hk } from '../../api/health';
import { EditableNumber } from '../../components/ui/Editable';
import { cn } from '../../lib/cn';

/** Today's "daily numbers" plus one-line links to the day's nutrition and workout. */
export function DailyNumbers({
  date,
  proteinTarget,
  showHealth = true,
}: {
  date: string;
  proteinTarget: number | null;
  showHealth?: boolean;
}) {
  const qc = useQueryClient();
  const metrics = useQuery({ queryKey: hk.metrics, queryFn: healthApi.metrics });
  const key = hk.metricLogs(date, date);
  const log = useQuery({ queryKey: key, queryFn: () => healthApi.metricLogs(date, date) });
  const diet = useQuery({
    queryKey: hk.diet(date),
    queryFn: () => healthApi.diet(date),
    enabled: showHealth,
  });
  const workout = useQuery({
    queryKey: hk.workout(date),
    queryFn: () => healthApi.workout(date),
    enabled: showHealth,
  });
  const values = log.data?.[0]?.values ?? {};

  const save = useMutation({
    mutationFn: (v: Record<string, number | null>) => healthApi.putMetricLog(date, v),
    onMutate: (v) => {
      const next = { ...values };
      for (const [k, x] of Object.entries(v)) {
        if (x == null) delete next[k];
        else next[k] = x;
      }
      qc.setQueryData<MetricLogDto[]>(key, [{ date, values: next }]);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['metricLogs'] }),
  });

  const ex = workout.data?.entries ?? [];
  const exDone = ex.filter((e) => e.done).length;
  const q = `?date=${date}`;

  return (
    <section aria-label="Daily numbers" className="rounded-xl border border-line bg-surface p-4">
      <h2 className="mb-3 font-semibold">Daily numbers</h2>
      {metrics.data?.length ? (
        <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
          {metrics.data.map((m) => {
            const v = values[m.id];
            const met = metricMet(m, v);
            return (
              <label key={m.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0 truncate">
                  {m.name}
                  {m.unit && <span className="text-muted"> ({m.unit})</span>}
                  {m.target != null && (
                    <span className="ml-1 text-xs text-muted">
                      {m.better === 'lower' ? `≤ ${m.target}` : `goal ${m.target}`}
                    </span>
                  )}
                </span>
                <span className="flex items-center gap-1">
                  {met != null && (
                    <span
                      className={cn('text-xs font-semibold', met ? 'text-good' : 'text-bad')}
                      aria-label={met ? 'target met' : 'target missed'}
                    >
                      {met ? '✓' : '✗'}
                    </span>
                  )}
                  <EditableNumber
                    label={m.name}
                    value={v ?? null}
                    min={-1e9}
                    max={1e9}
                    decimals={2}
                    step={1}
                    onCommit={(x) => save.mutate({ [m.id]: x })}
                    className="w-24 border-line"
                  />
                </span>
              </label>
            );
          })}
        </div>
      ) : (
        <p className="text-sm text-muted">
          Track numbers like problems solved or screen time.{' '}
          <Link to="/settings/numbers" className="font-medium text-board-3 underline dark:text-gold">
            Add them in Settings
          </Link>
          .
        </p>
      )}
      {showHealth && (
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 border-t border-line-2 pt-3 text-sm">
          <Link to={`/health/nutrition${q}`} className="text-muted hover:text-ink hover:underline">
            Protein: <b className="text-ink">{diet.data?.protein ?? 0} g</b>
            {proteinTarget ? ` of ${proteinTarget} g` : ''}
          </Link>
          <Link to={`/health/workouts${q}`} className="text-muted hover:text-ink hover:underline">
            Exercise:{' '}
            <b className="text-ink">{ex.length ? `${exDone} of ${ex.length} done` : 'nothing logged'}</b>
          </Link>
        </div>
      )}
    </section>
  );
}
