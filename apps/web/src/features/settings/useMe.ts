import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { MeDto } from '@lockin/shared';
import { useAuth } from '../../auth/AuthProvider';
import { HttpError } from '../../api/client';
import { useToast } from '../../components/feedback/Toast';

/**
 * Saves part of your account and puts the server's fresh copy into the signed-in user, so every page
 * (Today's day start, Progress's streak line, the main goal bar…) updates at once.
 */
export function useUpdateMe<V>(
  fn: (v: V) => Promise<MeDto>,
  opts: { success?: string; refetch?: string[][] } = {},
) {
  const { setUser } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: fn,
    onSuccess: (me) => {
      setUser(me);
      if (opts.success) toast.show(opts.success);
      for (const key of opts.refetch ?? []) qc.invalidateQueries({ queryKey: key });
    },
    onError: (e) =>
      toast.show(e instanceof HttpError ? e.message : 'Could not save. Check your connection.', {
        tone: 'error',
      }),
  });
}
