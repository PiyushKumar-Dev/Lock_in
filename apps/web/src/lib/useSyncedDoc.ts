import { useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { HttpError } from '../api/client';
import { useToast } from '../components/feedback/Toast';

/**
 * A document saved as a whole on every change (a week plan, a day's meals, a day's workout).
 * Changes show at once (optimistic); a server reply is applied only when no newer change is still
 * on its way, so a slow reply can't undo what you just did. On error the last good copy comes back.
 */
export function useSyncedDoc<T>(opts: {
  key: readonly unknown[];
  load: () => Promise<T>;
  save: (doc: T) => Promise<T>;
  empty: T;
  label: string;
  onSaved?: () => void;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const inflight = useRef(0);
  const query = useQuery({ queryKey: opts.key, queryFn: opts.load });
  const save = useMutation({
    mutationFn: opts.save,
    onMutate: async (doc: T) => {
      inflight.current++;
      await qc.cancelQueries({ queryKey: opts.key });
      const prev = qc.getQueryData<T>(opts.key);
      qc.setQueryData(opts.key, doc);
      return { prev };
    },
    onError: (err, _doc, ctx) => {
      if (ctx?.prev) qc.setQueryData(opts.key, ctx.prev);
      toast.show(
        err instanceof HttpError ? err.message : `Couldn't save ${opts.label}. Check your connection.`,
        {
          tone: 'error',
        },
      );
    },
    onSuccess: (doc) => {
      if (inflight.current === 1) qc.setQueryData(opts.key, doc);
    },
    onSettled: () => {
      inflight.current--;
      if (inflight.current === 0) opts.onSaved?.();
    },
  });
  const doc = query.data ?? opts.empty;
  const update = (fn: (d: T) => T) => save.mutate(fn(qc.getQueryData<T>(opts.key) ?? opts.empty));
  return { doc, isLoading: query.isLoading, update };
}
