import { useSyncExternalStore } from 'react';

const query = () =>
  typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(min-width: 48rem)') : null;

const subscribe = (l: () => void) => {
  const q = query();
  q?.addEventListener?.('change', l);
  return () => q?.removeEventListener?.('change', l);
};

/** True from tablet width up, where the side menu fits. Phones get the bar at the bottom instead. */
export const useWide = () =>
  useSyncExternalStore(
    subscribe,
    () => query()?.matches ?? true,
    () => true,
  );
