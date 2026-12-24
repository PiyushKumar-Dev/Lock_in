import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { DayDto, TemplateDto } from '@lockin/shared';
import { planningApi, qk } from '../../api/planning';
import { HttpError } from '../../api/client';
import { useToast } from '../../components/feedback/Toast';

type Mode = 'replace' | 'append';

/** Puts one of your day formats on a date. Replacing a day that already had a plan can be undone. */
export function useApplyFormat(date: string, onApplied?: () => void) {
  const qc = useQueryClient();
  const toast = useToast();
  const show = (day: DayDto) => {
    qc.setQueryData(qk.day(date), day);
    qc.invalidateQueries({ queryKey: qk.streak });
    qc.invalidateQueries({ queryKey: ['range'] });
    qc.invalidateQueries({ queryKey: ['categoryPage'] });
  };
  const fail = (e: unknown) =>
    toast.show(e instanceof HttpError ? e.message : 'Could not use that format. Check your connection.', {
      tone: 'error',
    });
  return useMutation({
    mutationFn: async ({ format, mode = 'replace' }: { format: TemplateDto; mode?: Mode }) => {
      // Read the day as it is now, not from a cache: this copy is what Undo puts back.
      const before = await planningApi.day(date);
      const after = await planningApi.applyTemplate(date, format.id, mode);
      return { before, after };
    },
    onSuccess: ({ before, after }, { format }) => {
      show(after);
      onApplied?.();
      if (before.blocks.length)
        toast.show(`"${format.name}" is on your day`, {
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
}
