import { useMutation, useQueryClient } from '@tanstack/react-query';
import { HttpError } from '../../api/client';
import { useToast } from '../../components/feedback/Toast';

/**
 * Runs one friend/group action, shows a toast, and refetches everything social (lists, profiles,
 * search results), because one action can change several of them at once.
 */
export function useSocialAction<V, R>(fn: (v: V) => Promise<R>, success?: string | ((r: R) => string)) {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: fn,
    onSuccess: (r) => {
      if (success) toast.show(typeof success === 'function' ? success(r) : success);
    },
    onError: (e) =>
      toast.show(e instanceof HttpError ? e.message : 'Something went wrong. Try again.', { tone: 'error' }),
    onSettled: () => {
      for (const key of [['friends'], ['profile'], ['search'], ['groups'], ['invite']])
        void qc.invalidateQueries({ queryKey: key });
    },
  });
}
