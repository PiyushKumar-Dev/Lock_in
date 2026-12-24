import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { dayTotals, schedule, taskScoreDate } from '@lockin/shared';
import { useAuth } from '../../auth/AuthProvider';
import { trackingApi, tk } from '../../api/tracking';
import { slotsOf } from './moment';
import { useDay } from './useDay';

/**
 * A day with its score worked out on the spot, so a tick shows at once. It uses the same shared rules as the
 * server, whose copy is the one that counts. `nowMin` is null for any day that isn't today.
 */
export function useDayScore(date: string, nowMin: number | null) {
  const { user } = useAuth();
  const day = useDay(date);
  const tasks = useQuery({
    queryKey: tk.tasks({ for: date }),
    queryFn: () => trackingApi.tasks({ for: date, status: 'all' }),
  });
  const { blocks } = day.day;
  const dayStart = user?.settings.dayStart;
  const line = user?.settings.streakAt ?? 60;
  const timings = useMemo(() => schedule(blocks, dayStart), [blocks, dayStart]);
  const slots = useMemo(() => slotsOf(blocks, timings, nowMin), [blocks, timings, nowMin]);
  const items = tasks.data?.items ?? [];
  const scoring = items.filter((t) => taskScoreDate(t) === date);
  const totals = dayTotals(blocks, scoring, dayStart, timings);
  const score = blocks.length || tasks.data ? totals.score : day.day.score.score;
  return {
    day,
    blocks,
    timings,
    slots,
    tasks: items,
    tasksLoading: tasks.isLoading,
    totals,
    /** Things that can still be done today: open blocks and open tasks that count for this day. */
    open:
      blocks.filter((b) => b.status === 'pending').length +
      scoring.filter((t) => !t.done && !t.missed).length,
    score,
    /** The score a day needs to count. */
    line,
    locked: score != null && score >= line,
  };
}
