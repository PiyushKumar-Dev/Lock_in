import { useQuery } from '@tanstack/react-query';
import { DEFAULT_LOCK, type LockId } from '@lockin/shared';
import { accountApi } from '../../api/account';
import { planningApi, qk } from '../../api/planning';
import { useAuth } from '../../auth/AuthProvider';
import { useUpdateMe } from '../../features/settings/useMe';
import { applyLock } from './useLock';

/** Your lock, the streak that earns the others, and a way to change it. */
export function useLocks() {
  const { user } = useAuth();
  const streak = useQuery({ queryKey: qk.streak, queryFn: planningApi.streak });
  const save = useUpdateMe(accountApi.patchSettings);
  const mine = user?.settings.lock ?? DEFAULT_LOCK;
  return {
    mine,
    best: streak.data?.best ?? 0,
    current: streak.data?.current ?? 0,
    loaded: streak.data !== undefined,
    choose: (lock: LockId) => {
      if (lock === mine) return;
      applyLock(lock); // the app changes colour at once, and goes back if saving fails
      save.mutate({ lock }, { onError: () => applyLock(mine) });
    },
  };
}
