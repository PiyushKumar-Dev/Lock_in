import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { addMonths, type MonthGoalDto, type MonthGoalInput } from '@lockin/shared';
import { HttpError } from '../../api/client';
import { trackingApi, tk } from '../../api/tracking';
import { useToast } from '../../components/feedback/Toast';

/** The goals of one month. Changes show at once and are put back if saving fails. */
export function useMonthGoals(month: string) {
  const qc = useQueryClient();
  const toast = useToast();
  const key = tk.monthGoals(month);
  const query = useQuery({ queryKey: key, queryFn: () => trackingApi.monthGoals(month) });
  const fail = (label: string) => (err: unknown) =>
    toast.show(err instanceof HttpError ? err.message : `Couldn't ${label}. Check your connection.`, {
      tone: 'error',
    });
  const refresh = () => qc.invalidateQueries({ queryKey: key });

  const patch = useMutation({
    mutationFn: ({ id, p }: { id: string; p: Partial<MonthGoalInput> }) => trackingApi.patchMonthGoal(id, p),
    onMutate: async ({ id, p }) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<MonthGoalDto[]>(key);
      qc.setQueryData<MonthGoalDto[]>(key, (gs) =>
        gs?.map((g) => (g.id === id ? ({ ...g, ...p } as MonthGoalDto) : g)),
      );
      return { prev };
    },
    onError: (e, _v, ctx) => {
      qc.setQueryData(key, ctx?.prev);
      fail('update the goal')(e);
    },
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: string) => trackingApi.deleteMonthGoal(id),
    onMutate: async (id) => {
      const prev = qc.getQueryData<MonthGoalDto[]>(key);
      qc.setQueryData<MonthGoalDto[]>(key, (gs) => gs?.filter((g) => g.id !== id));
      return { prev };
    },
    onError: (e, _v, ctx) => {
      qc.setQueryData(key, ctx?.prev);
      fail('delete the goal')(e);
    },
    onSettled: refresh,
  });
  const add = useMutation({
    mutationFn: trackingApi.addMonthGoal,
    onError: fail('add the goal'),
    onSettled: refresh,
  });
  const carry = useMutation({
    mutationFn: () => trackingApi.carryGoals(addMonths(month, -1), month),
    onSuccess: (r) =>
      toast.show(
        r.items.length
          ? `Brought ${r.items.length} unfinished ${r.items.length > 1 ? 'goals' : 'goal'} here`
          : 'Nothing left to bring over',
      ),
    onError: fail('bring goals over'),
    onSettled: refresh,
  });
  return { items: query.data ?? [], isLoading: query.isLoading, patch, remove, add, carry };
}
