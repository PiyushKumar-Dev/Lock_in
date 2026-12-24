import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { BlockDto, BlockPatch, DayDto } from '@lockin/shared';
import { newId, planningApi, qk, type NewBlock } from '../../api/planning';
import { useToast } from '../../components/feedback/Toast';
import { HttpError } from '../../api/client';
import { focusSession } from '../focus/session';

const emptyDay = (date: string): DayDto => ({
  date,
  notes: '',
  blocks: [],
  score: { score: null, credit: 0, missed: 0, done: 0, total: 0, plannedMin: 0, qualifies: false },
});

export const blankBlock = (over: Partial<BlockDto> = {}): BlockDto => ({
  id: newId(),
  title: '',
  categoryId: null,
  plannedMin: 30,
  actualMin: null,
  fixedStart: null,
  startedAt: null,
  status: 'pending',
  notes: '',
  position: 0,
  ...over,
});

/** Unsaved changes per day. Shared by every component using that day (Today and the focus timer). */
const pending = new WeakMap<QueryClient, Map<string, number>>();
function count(qc: QueryClient, date: string, by = 0): number {
  const days = pending.get(qc) ?? new Map<string, number>();
  pending.set(qc, days);
  const n = (days.get(date) ?? 0) + by;
  days.set(date, n);
  return n;
}

const withPositions = (blocks: BlockDto[]) => blocks.map((b, i) => ({ ...b, position: i }));

/**
 * Today page data: the day query plus mutations with optimistic updates and rollback.
 * Server responses only replace the cache once no other edit to the same day is in flight,
 * so a slow response can't overwrite something typed after it. Changes to one day are sent one after
 * another, so you can add a block and finish it while the server is still waking up.
 */
export function useDay(date: string) {
  const qc = useQueryClient();
  const toast = useToast();
  const key = qk.day(date);

  const query = useQuery({
    queryKey: key,
    queryFn: () => planningApi.day(date),
    placeholderData: emptyDay(date),
  });

  const run = useMutation({
    scope: { id: `day:${date}` },
    mutationFn: (job: { send: () => Promise<DayDto>; optimistic: (d: DayDto) => DayDto; label: string }) =>
      job.send(),
    onMutate: async (job) => {
      count(qc, date, 1);
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<DayDto>(key) ?? emptyDay(date);
      qc.setQueryData<DayDto>(key, job.optimistic(prev));
      return { prev };
    },
    onError: (err, job, ctx) => {
      if (ctx) qc.setQueryData(key, ctx.prev);
      toast.show(err instanceof HttpError ? err.message : `Couldn't ${job.label}. Check your connection.`, {
        tone: 'error',
      });
    },
    onSuccess: (day) => {
      if (count(qc, date) === 1) qc.setQueryData(key, day);
    },
    onSettled: () => {
      if (count(qc, date, -1) === 0) {
        qc.invalidateQueries({ queryKey: qk.streak });
        qc.invalidateQueries({ queryKey: qk.categories });
        qc.invalidateQueries({ queryKey: ['range'] });
        qc.invalidateQueries({ queryKey: ['categoryPage'] });
      }
    },
  });

  return useMemo(() => {
    const day = query.data ?? emptyDay(date);
    const mutate = run.mutate;
    const map = (fn: (b: BlockDto[]) => BlockDto[]) => (d: DayDto) => ({
      ...d,
      blocks: withPositions(fn(d.blocks)),
    });

    return {
      day,
      /** Nothing is known about this day yet: no answer from the server and no saved copy. */
      isLoading: query.isPlaceholderData || query.isLoading,
      /** The server gave no answer and there is no saved copy, so the plan must not look empty. */
      failed: query.isError && query.data === undefined,
      retry: query.refetch,

      patch(id: string, patch: BlockPatch) {
        if (patch.status && patch.status !== 'pending') focusSession.endFor(id);
        mutate({
          label: 'save the change',
          send: () => planningApi.patchBlock(date, id, patch),
          optimistic: map((bs) => bs.map((b) => (b.id === id ? ({ ...b, ...patch } as BlockDto) : b))),
        });
      },

      add(index?: number, over: Partial<BlockDto> = {}) {
        const block = blankBlock(over);
        mutate({
          label: 'add the block',
          send: () => planningApi.addBlock(date, block as NewBlock, index),
          optimistic: map((bs) => {
            const next = [...bs];
            next.splice(index ?? next.length, 0, block);
            return next;
          }),
        });
        return block.id;
      },

      remove(id: string) {
        const current = qc.getQueryData<DayDto>(qk.day(date)) ?? day;
        const index = current.blocks.findIndex((b) => b.id === id);
        const removed = current.blocks[index];
        if (!removed) return;
        focusSession.endFor(id);
        mutate({
          label: 'delete the block',
          send: () => planningApi.deleteBlock(date, id),
          optimistic: map((bs) => bs.filter((b) => b.id !== id)),
        });
        toast.show(`Deleted "${removed.title || 'Untitled block'}"`, {
          action: {
            label: 'Undo',
            run: () =>
              mutate({
                label: 'restore the block',
                send: () => planningApi.addBlock(date, removed as NewBlock, index),
                optimistic: map((bs) => {
                  const next = [...bs];
                  next.splice(index, 0, removed);
                  return next;
                }),
              }),
          },
        });
      },

      reorder(ids: string[]) {
        mutate({
          label: 'reorder',
          send: () => planningApi.reorder(date, ids),
          optimistic: map((bs) => ids.map((i) => bs.find((b) => b.id === i)!).filter(Boolean)),
        });
      },

      setNotes(notes: string) {
        mutate({
          label: 'save notes',
          send: () => planningApi.setNotes(date, notes),
          optimistic: (d) => ({ ...d, notes }),
        });
      },
    };
  }, [
    query.data,
    query.isPlaceholderData,
    query.isLoading,
    query.isError,
    query.refetch,
    run.mutate,
    date,
    qc,
    toast,
  ]);
}
