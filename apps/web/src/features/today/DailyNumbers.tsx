import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { metricMet, type MetricLogDto } from '@lockin/shared';
import { healthApi, hk } from '../../api/health';
import { EditableNumber } from '../../components/ui/Editable';
import { Icon } from '../../components/ui/Icon';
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
    <section aria-label="Daily numbers" className="card p-5 sm:p-6">
      <h2 className="display text-xl">Daily numbers</h2>
      {metrics.data?.length ? (
        <ul className="mt-2 divide-y-2 divide-line-2">
          {metrics.data.map((m) => {
            const v = values[m.id];
            const met = metricMet(m, v);
            const goal =
              m.target != null && (m.better === 'lower' ? `at most ${m.target}` : `goal ${m.target}`);
            const about = [m.unit, goal].filter(Boolean).join(', ');
            return (
              <li key={m.id}>
                <label className="flex items-center gap-2 py-1.5">
                  <span className="min-w-0 flex-1">
                    <span className="font-bold">{m.name}</span>
                    {about && <span className="ml-2 text-[15px] text-muted">{about}</span>}
                  </span>
                  {met != null && (
                    <span role="img" aria-label={met ? 'target met' : 'target missed'}>
                      <Icon
                        name={met ? 'check' : 'cross'}
                        className={cn('size-5', met ? 'text-good' : 'text-bad')}
                        strokeWidth={3.4}
                      />
                    </span>
                  )}
                  <EditableNumber
                    label={m.name}
                    value={v ?? null}
                    min={-1e9}
                    max={1e9}
                    decimals={2}
                    step={1}
                    placeholder="0"
                    onCommit={(x) => save.mutate({ [m.id]: x })}
                    className="w-22! rounded-xl! border-line! font-bold"
                  />
                </label>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-1 text-muted">
          Count anything you like, such as problems solved or screen time.{' '}
          <Link to="/settings/numbers" className="textlink text-ink">
            Add a number
          </Link>
        </p>
      )}
      {showHealth && (
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 border-t-2 border-line-2 pt-3 text-[15px]">
          <Link to={`/health/nutrition${q}`} className="text-muted hover:text-ink">
            Protein <b className="text-ink">{diet.data?.protein ?? 0} g</b>
            {proteinTarget ? ` of ${proteinTarget} g` : ''}
          </Link>
          <Link to={`/health/workouts${q}`} className="text-muted hover:text-ink">
            Exercise{' '}
            <b className="text-ink">{ex.length ? `${exDone} of ${ex.length} done` : 'nothing yet'}</b>
          </Link>
        </div>
      )}
    </section>
  );
}
