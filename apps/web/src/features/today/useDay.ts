import { useMemo, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { BlockDto, BlockPatch, DayDto } from '@lockin/shared';
import { newId, planningApi, qk, type NewBlock } from '../../api/planning';
import { useToast } from '../../components/feedback/Toast';
import { HttpError } from '../../api/client';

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

const withPositions = (blocks: BlockDto[]) => blocks.map((b, i) => ({ ...b, position: i }));

/**
 * Today page data: the day query plus mutations with optimistic updates and rollback.
 * Server responses only replace the cache once no other edit to the same day is in flight,
 * so a slow response can't overwrite something typed after it.
 */
export function useDay(date: string) {
  const qc = useQueryClient();
  const toast = useToast();
  const key = qk.day(date);
  const inflight = useRef(0);

  const query = useQuery({
    queryKey: key,
    queryFn: () => planningApi.day(date),
    placeholderData: emptyDay(date),
  });

  const run = useMutation({
    mutationFn: (job: { send: () => Promise<DayDto>; optimistic: (d: DayDto) => DayDto; label: string }) =>
      job.send(),
    onMutate: async (job) => {
      inflight.current++;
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
      if (inflight.current === 1) qc.setQueryData(key, day);
    },
    onSettled: () => {
      inflight.current--;
      if (inflight.current === 0) {
        qc.invalidateQueries({ queryKey: qk.streak });
        qc.invalidateQueries({ queryKey: qk.categories }); // applying a starter can create categories
        qc.invalidateQueries({ queryKey: ['range'] });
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
      isLoading: query.isLoading,
      isError: query.isError,

      patch(id: string, patch: BlockPatch) {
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

      start(id: string, nowHHmm: string) {
        mutate({
          label: 'record the start',
          send: () => planningApi.start(date, id),
          optimistic: map((bs) => bs.map((b) => (b.id === id ? { ...b, startedAt: nowHHmm } : b))),
        });
      },

      setNotes(notes: string) {
        mutate({
          label: 'save notes',
          send: () => planningApi.setNotes(date, notes),
          optimistic: (d) => ({ ...d, notes }),
        });
      },

      replaceWith(send: () => Promise<DayDto>, label: string) {
        mutate({ label, send, optimistic: (d) => d });
      },
    };
  }, [query.data, query.isLoading, query.isError, run.mutate, date, qc, toast]);
}
