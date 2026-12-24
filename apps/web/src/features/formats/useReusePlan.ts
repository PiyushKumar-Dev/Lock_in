import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { DayDto, TemplateDto } from '@lockin/shared';
import { planningApi, qk } from '../../api/planning';
import { HttpError } from '../../api/client';
import { useToast } from '../../components/feedback/Toast';
import { focusSession } from '../focus/session';

type Mode = 'replace' | 'append';

/**
 * Puts a ready plan on a date: one of your day formats, or another day's plan. Replacing a day that already
 * had a plan can be undone.
 */
export function useReusePlan(date: string, onDone?: () => void) {
  const qc = useQueryClient();
  const toast = useToast();
  const show = (day: DayDto) => {
    qc.setQueryData(qk.day(date), day);
    qc.invalidateQueries({ queryKey: qk.streak });
    qc.invalidateQueries({ queryKey: ['range'] });
    qc.invalidateQueries({ queryKey: ['categoryPage'] });
  };
  const fail = (e: unknown) =>
    toast.show(e instanceof HttpError ? e.message : 'Could not use that plan. Check your connection.', {
      tone: 'error',
    });
  const run = useMutation({
    mutationFn: async ({ send }: { send: () => Promise<DayDto>; name: string; mode: Mode }) => {
      // Read the day as it is now, not from a cache: this copy is what Undo puts back.
      const before = await planningApi.day(date);
      return { before, after: await send() };
    },
    onSuccess: ({ before, after }, { name, mode }) => {
      if (mode === 'replace') focusSession.endOn(date);
      show(after);
      onDone?.();
      if (before.blocks.length)
        toast.show(`${name} is on your day`, {
          ms: 10_000,
          action: {
            label: 'Undo',
            run: () =>
              planningApi
                .putDay(date, {
                  notes: before.notes,
                  blocks: before.blocks.map(({ position: _position, ...b }) => b),
                })
                .then(show, fail),
          },
        });
    },
    onError: fail,
  });
  return {
    busy: run.isPending,
    useFormat: (f: TemplateDto, mode: Mode = 'replace') =>
      run.mutate({ name: `"${f.name}"`, mode, send: () => planningApi.applyTemplate(date, f.id, mode) }),
    copyDay: (from: string, name = 'That plan') =>
      run.mutate({ name, mode: 'replace', send: () => planningApi.copyFrom(date, from, 'replace') }),
  };
}
